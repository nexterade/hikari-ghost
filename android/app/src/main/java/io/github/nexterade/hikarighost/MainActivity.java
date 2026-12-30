package io.github.nexterade.hikarighost;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.AssetManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
import android.util.Base64;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import com.chaquo.python.Python;
import com.chaquo.python.android.AndroidPlatform;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/** A WebView in front of ghost.py, which runs inside the app. */
public class MainActivity extends Activity {
    private static final int ASK_STORAGE = 1;
    private static final int PICK_FILES = 2;

    private WebView web;
    private String origin;
    private boolean started;
    private boolean asking;
    private ValueCallback<Uri[]> picking;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(0xFF0D0F14);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        s.setUserAgentString(s.getUserAgentString() + " HikariApp");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (origin != null && url.toString().startsWith(origin + "/")) return false;
                try {                                  // links in a chat open in the browser
                    startActivity(new Intent(Intent.ACTION_VIEW, url));
                } catch (ActivityNotFoundException e) {
                    toast("No app can open this link");
                }
                return true;
            }
        });
        // "Open export" in the page; this client also shows the page's confirm dialogs
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> result, FileChooserParams params) {
                if (picking != null) picking.onReceiveValue(null);
                picking = result;
                Intent pick = new Intent(Intent.ACTION_GET_CONTENT)
                        .addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("*/*")
                        .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                try {
                    startActivityForResult(pick, PICK_FILES);
                } catch (ActivityNotFoundException e) {
                    picking = null;
                    toast("No file picker on this phone");
                    return false;
                }
                return true;
            }
        });
        // only our own page is ever loaded here: other links open in the browser
        web.addJavascriptInterface(new Saver(), "hgSave");
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        if (code != PICK_FILES || picking == null) return;
        Uri[] files = null;
        if (result == RESULT_OK && data != null) {
            if (data.getClipData() != null) {
                files = new Uri[data.getClipData().getItemCount()];
                for (int i = 0; i < files.length; i++) files[i] = data.getClipData().getItemAt(i).getUri();
            } else if (data.getData() != null) {
                files = new Uri[]{data.getData()};
            }
        }
        picking.onReceiveValue(files);
        picking = null;
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (started) return;
        if (hasStorage()) startServer();
        else if (!asking) askForStorage();
    }

    private boolean hasStorage() {
        if (Build.VERSION.SDK_INT >= 30) return Environment.isExternalStorageManager();
        return checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED;
    }

    private void askForStorage() {
        asking = true;
        new AlertDialog.Builder(this)
                .setTitle("Allow file access")
                .setMessage("HikariGhost reads your chat export from this phone. Nothing is uploaded.")
                .setCancelable(false)
                .setPositiveButton("Allow", (dialog, which) -> {
                    asking = false;
                    if (Build.VERSION.SDK_INT >= 30) {
                        try {
                            startActivity(new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,
                                    Uri.parse("package:" + getPackageName())));
                        } catch (ActivityNotFoundException e) {
                            startActivity(new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION));
                        }
                    } else {
                        requestPermissions(new String[]{Manifest.permission.READ_EXTERNAL_STORAGE,
                                Manifest.permission.WRITE_EXTERNAL_STORAGE}, ASK_STORAGE);
                    }
                })
                .setNegativeButton("Exit", (dialog, which) -> finish())
                .show();
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        if (code != ASK_STORAGE || started) return;
        if (hasStorage()) startServer();
        else finish();
    }

    private void startServer() {
        started = true;
        new Thread(() -> {
            try {
                File dir = new File(getFilesDir(), "web");
                copyAssets(getAssets(), "web", dir);
                if (!Python.isStarted()) Python.start(new AndroidPlatform(getApplicationContext()));
                String[] info = Python.getInstance().getModule("hvapp")
                        .callAttr("start", dir.getAbsolutePath(),
                                Environment.getExternalStorageDirectory().getAbsolutePath())
                        .toString().split(" ");
                runOnUiThread(() -> {
                    origin = "http://127.0.0.1:" + info[0];
                    CookieManager.getInstance().setCookie(origin, "hg=" + info[1] + "; Path=/; HttpOnly; SameSite=Strict",
                            done -> web.loadUrl(origin + "/"));
                });
            } catch (Exception e) {
                runOnUiThread(() -> toast("Could not start: " + e.getMessage()));
            }
        }).start();
    }

    private static void copyAssets(AssetManager assets, String from, File to) throws IOException {
        String[] names = assets.list(from);
        if (names != null && names.length > 0) {
            if (!to.isDirectory() && !to.mkdirs()) throw new IOException("Cannot create " + to);
            for (String name : names) copyAssets(assets, from + "/" + name, new File(to, name));
            return;
        }
        try (InputStream in = assets.open(from); OutputStream out = new FileOutputStream(to)) {
            copy(in, out);
        }
    }

    private static void copy(InputStream in, OutputStream out) throws IOException {
        byte[] buffer = new byte[65536];
        for (int n; (n = in.read(buffer)) > 0; ) out.write(buffer, 0, n);
    }

    /** An attachment goes to Download/HikariGhost; a file that is there is never replaced. */
    private class Saver {
        @JavascriptInterface
        @SuppressWarnings("deprecation")
        public void pulse(int ms) {
            Vibrator vibrator = (Vibrator) getSystemService(VIBRATOR_SERVICE);
            if (vibrator == null || !vibrator.hasVibrator() || ms <= 0) return;
            int length = Math.min(ms, 80);
            if (Build.VERSION.SDK_INT >= 26) {
                int strength = vibrator.hasAmplitudeControl()
                        ? Math.max(60, Math.min(255, length * 255 / 60))
                        : VibrationEffect.DEFAULT_AMPLITUDE;
                vibrator.vibrate(VibrationEffect.createOneShot(length, strength));
            } else {
                vibrator.vibrate(length);
            }
        }

        @JavascriptInterface
        public void save(String name, String base64) {
            try {
                File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "HikariGhost");
                if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("Cannot create the folder");
                String safe = name.replaceAll("[\\\\/:*?\"<>|\\x00-\\x1f]", "_");
                if (safe.startsWith(".")) safe = "_" + safe;
                File target = new File(dir, safe);
                for (int n = 2; target.exists(); n++) target = new File(dir, n + "-" + safe);
                try (OutputStream out = new FileOutputStream(target)) {
                    out.write(Base64.decode(base64, Base64.DEFAULT));
                }
                String saved = target.getName();
                runOnUiThread(() -> toast("Saved to Download/HikariGhost/" + saved));
            } catch (IOException | IllegalArgumentException e) {
                runOnUiThread(() -> toast("Could not save the file"));
            }
        }
    }

    private void toast(String text) {
        Toast.makeText(this, text, Toast.LENGTH_LONG).show();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }
}
