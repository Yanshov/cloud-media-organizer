plugins {
    id("com.android.application") version "8.7.3"
    id("org.jetbrains.kotlin.android") version "2.0.21"
    id("org.jetbrains.kotlin.plugin.compose") version "2.0.21"
}

android {
    namespace = "io.github.yanshov.search"
    compileSdk = 35
    defaultConfig {
        applicationId = namespace
        minSdk = 26
        targetSdk = 35
        versionCode = 8
        versionName = "0.3.2"
        val loginApp = providers.gradleProperty("guangyaLoginAppId").orNull.orEmpty().trim()
        require(loginApp.isEmpty() || (loginApp.matches(Regex("[a-zA-Z0-9_-]{1,128}")) &&
            !loginApp.startsWith("dvlp_", ignoreCase = true))) { "光鸭登录应用 ID 格式错误" }
        buildConfigField("String", "GUANGYA_LOGIN_APP_ID", "\"$loginApp\"")
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
    implementation(platform("androidx.compose:compose-bom:2024.12.01"))
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-core")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.lifecycle:lifecycle-viewmodel-ktx:2.8.7")
    implementation("io.coil-kt:coil-compose:2.7.0")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
}

val bundleRules by tasks.registering(Exec::class) {
    inputs.files(fileTree("../src") { include("*.js") }, "engine.js", "../scripts/build-android.cjs")
    outputs.file(layout.buildDirectory.file("generated/search/engine.js"))
    commandLine("node", "../scripts/build-android.cjs")
}
android.sourceSets["main"].assets.srcDir(layout.buildDirectory.dir("generated/search"))
tasks.named("preBuild") { dependsOn(bundleRules) }
