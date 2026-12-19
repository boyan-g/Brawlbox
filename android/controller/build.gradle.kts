plugins { id("com.android.application") }

val siteUrl = providers.gradleProperty("bbSiteUrl").get()
val siteHost = java.net.URI(siteUrl).host ?: "example.com"

android {
    namespace = "com.brawlbox.controller"
    compileSdk = 35
    defaultConfig {
        applicationId = "com.brawlbox.controller"
        minSdk = 24
        targetSdk = 34
        versionCode = 1
        versionName = "1.0"
        resValue("string", "default_site_url", siteUrl)
        manifestPlaceholders["siteHost"] = siteHost
    }
    signingConfigs {
        // A fixed key, so every new build installs over the previous one
        getByName("debug") {
            storeFile = rootProject.file("debug.keystore")
            storePassword = "android"
            keyAlias = "androiddebugkey"
            keyPassword = "android"
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    // Google's ready-made QR scanner (runs inside Play services, no camera permission needed)
    implementation("com.google.android.gms:play-services-code-scanner:16.1.0")
}
