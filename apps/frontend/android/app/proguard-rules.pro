# R8 rules for the release build (minifyEnabled true, shrinkResources true).
#
# The libraries already ship consumer rules that R8 merges in: Capacitor keeps
# every Plugin subclass and its annotated methods (@capacitor/android
# proguard-rules.pro), and @capgo/capacitor-social-login keeps com.getcapacitor.**,
# its own package, gms.auth, googleid, androidx.credentials and okhttp. The
# rules below repeat what the app cannot start without, so they do not depend
# on a third-party file staying as it is: each names what is reached by
# reflection or by a string R8 cannot see. The merged result is written to
# app/build/outputs/mapping/release/configuration.txt on every release build.

# --- Stack traces -----------------------------------------------------------
# Keep line numbers so Play's crash reports deobfuscate with the mapping file
# that bundleRelease writes into the AAB (BUNDLE-METADATA).
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

# --- Capacitor bridge -------------------------------------------------------
# Capacitor reads @CapacitorPlugin, @PluginMethod and @Permission at runtime.
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod
# PluginManager loads each plugin with Class.forName() on the "classpath"
# strings in assets/capacitor.plugins.json, and PluginHandle builds it with
# getDeclaredConstructor().newInstance(); R8 never sees those strings.
-keep class com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin public class * { *; }
-keep public class * extends com.getcapacitor.Plugin { *; }
# The WebView JavaScript bridge: MessageHandler.postMessage and every other
# @JavascriptInterface method is called by name from JavaScript.
-keepattributes JavascriptInterface
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# --- Google sign-in (@capgo/capacitor-social-login) --------------------------
# Credential Manager finds its Play services provider by a class name in
# manifest metadata, then instantiates it reflectively.
-if class androidx.credentials.CredentialManager
-keep class androidx.credentials.playservices.** { *; }
