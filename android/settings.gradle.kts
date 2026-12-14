pluginManagement {
    repositories {
        google { content { includeGroupByRegex("com[.]android.*|androidx.*|com[.]google[.](testing|firebase).*") } }
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositories {
        google { content { includeGroupByRegex("com[.]android.*|androidx.*|com[.]google[.](testing|firebase).*") } }
        mavenCentral()
    }
}
rootProject.name = "CloudMediaSearch"
