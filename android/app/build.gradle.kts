plugins {
    id("com.android.application")
    id("com.chaquo.python")
}

// The app ships the same files as the Termux version. They are copied from the
// repository root when the build is configured, so there is only one source.
val repo = rootDir.parentFile
val webAssets = layout.projectDirectory.dir("build-input/assets")
val pySources = layout.projectDirectory.dir("build-input/python")
delete(webAssets, pySources)
copy {
    from(repo) { include("index.html", "core.js", "look.js", "export.js", "md.js", "app.js",
        "desk.css", "app.css", "icon.svg", "VERSION", "fonts/**") }
    into(webAssets.dir("web"))
}
copy {
    from(repo) { include("ghost.py") }
    into(pySources)
}

val appVersion = repo.resolve("VERSION").readText().trim()
val parts = appVersion.split(".").map { it.toInt() }
val keystore: String? = System.getenv("HG_KEYSTORE")

android {
    namespace = "io.github.nexterade.hikarighost"
    compileSdk = 35

    defaultConfig {
        applicationId = "io.github.nexterade.hikarighost"
        minSdk = 24
        targetSdk = 34
        versionCode = parts[0] * 10000 + parts[1] * 100 + parts[2]
        versionName = appVersion
        ndk { abiFilters += "arm64-v8a" }
    }

    signingConfigs {
        if (!keystore.isNullOrEmpty()) create("release") {
            storeFile = file(keystore)
            storePassword = System.getenv("HG_KEYSTORE_PASSWORD")
            keyAlias = "hikari"
            keyPassword = System.getenv("HG_KEYSTORE_PASSWORD")
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.findByName("release")
        }
    }
    sourceSets["main"].assets.srcDir(webAssets)
}

chaquopy {
    defaultConfig { version = "3.12" }
    sourceSets { getByName("main") { srcDir(pySources) } }
}
