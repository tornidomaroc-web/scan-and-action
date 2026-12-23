package com.scanaction.app;

import android.content.Intent;
import android.os.Bundle;
import android.util.Log;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginHandle;

import ee.forgr.capacitor.social.login.GoogleProvider;
import ee.forgr.capacitor.social.login.ModifiedMainActivityForSocialLoginPlugin;
import ee.forgr.capacitor.social.login.SocialLoginPlugin;

/**
 * Implements ModifiedMainActivityForSocialLoginPlugin and forwards Google's
 * authorization result (onActivityResult below): @capgo/capacitor-social-login
 * requires both before it accepts Google scopes, and without them every
 * Google sign-in on Android was rejected with "You CANNOT use scopes without
 * modifying the main activity" before any Google sheet appeared.
 */
public class MainActivity extends BridgeActivity implements ModifiedMainActivityForSocialLoginPlugin {

    /**
     * The largest text zoom, in percent: iOS xxxLarge (23/17 = 135.29%),
     * rounded DOWN so it never exceeds TEXT_SCALE_CAP in
     * src/native/textScale.ts. If it did, the web layer would measure a zoom
     * above its cap and pull the root down on top of this one
     * (textScale.test.ts pins the two together).
     */
    static final int TEXT_ZOOM_CAP_PERCENT = 135;

    private static final String TAG = "ScanActionTextZoom";

    /**
     * The WebView's text zoom for a system font scale: the scale itself up to
     * the cap. Android's WebView applies the font scale to the glyphs only,
     * never to rem or em lengths; capping it here, instead of shrinking the
     * page's root in JavaScript, keeps every control at its size while the
     * text stops at the cap (restyle PR 3 measured Detail's back button at
     * 30x30 px under the JavaScript cap at font scale 2.0).
     */
    static int cappedTextZoom(float fontScale) {
        if (Float.isNaN(fontScale) || fontScale <= 0f) return 100;
        return Math.min(Math.round(fontScale * 100f), TEXT_ZOOM_CAP_PERCENT);
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Fallback: any failure leaves the WebView's own zoom in place, and
        // src/native/textScale.ts, which measures the zoom actually applied,
        // still holds the text at the cap as it did before this change.
        // A font size change recreates this activity (fontScale is not in
        // android:configChanges), so this runs again with the new scale.
        try {
            WebView webView = getBridge().getWebView();
            float fontScale = getResources().getConfiguration().fontScale;
            int zoom = cappedTextZoom(fontScale);
            webView.getSettings().setTextZoom(zoom);
            Log.i(TAG, "fontScale=" + fontScale + " textZoom=" + zoom);
        } catch (RuntimeException e) {
            Log.w(TAG, "text zoom cap not applied; the web layer's cap holds", e);
        }
    }

    /**
     * After Credential Manager returns the ID token, the plugin asks Google's
     * AuthorizationClient for the requested scopes. When Google needs the
     * person's consent it starts a screen with a request code in
     * [REQUEST_AUTHORIZE_GOOGLE_MIN, REQUEST_AUTHORIZE_GOOGLE_MAX), and the
     * result comes back here, not to the plugin: Capacitor routes only codes
     * a plugin registered itself. Without this hand-off the sign-in waits for
     * that result forever.
     */
    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode < GoogleProvider.REQUEST_AUTHORIZE_GOOGLE_MIN
                || requestCode >= GoogleProvider.REQUEST_AUTHORIZE_GOOGLE_MAX) {
            return;
        }
        PluginHandle handle = getBridge().getPlugin("SocialLogin");
        Plugin plugin = handle == null ? null : handle.getInstance();
        if (plugin instanceof SocialLoginPlugin) {
            ((SocialLoginPlugin) plugin).handleGoogleLoginIntent(requestCode, data);
        } else {
            Log.e("ScanActionGoogle", "Google authorization result dropped: SocialLogin plugin not loaded");
        }
    }

    /** The plugin's marker: this activity forwards Google's results (above). */
    @Override
    public void IHaveModifiedTheMainActivityForTheUseWithSocialLoginPlugin() {}
}
