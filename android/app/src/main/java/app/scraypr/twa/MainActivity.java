package app.scraypr.twa;

import android.annotation.SuppressLint;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Toast;

/**
 * The Sportykit Android shell.
 *
 * Deliberately thin: the product is the web app, so the shell must not fork it.
 * What it does add is the handful of things a browser tab cannot give you:
 *   · a real home-screen icon and no address bar
 *   · an external browser for anything that is not Sportykit (payment pages,
 *     booking codes, watch links) so a provider redirect can never trap the
 *     user inside the shell
 *   · a native file download path for CSV/slip exports
 *   · an honest offline screen instead of Chrome's error page
 *   · hardware back mapped to WebView history, then "press again to exit"
 */
public class MainActivity extends android.app.Activity {

    /* Both hostnames stay inside the shell: sportykit.vercel.app is the current
       one, scraypr.vercel.app is where older links and installs still point.
       Bouncing either to a browser would strand those users. */
    private static final String[] HOME_HOSTS = { "sportykit.vercel.app", "scraypr.vercel.app" };

    private WebView web;
    private TextView offline;
    private long lastBack = 0L;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(getResources().getColor(R.color.sportykit_shell));

        web = new WebView(this);
        web.setBackgroundColor(getResources().getColor(R.color.sportykit_shell));
        web.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setUserAgentString(s.getUserAgentString() + " SportykitApp/2.5.0");
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
        }
        CookieManager.getInstance().setAcceptCookie(true);

        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                return routeOut(req.getUrl());
            }

            @Override
            @SuppressWarnings("deprecation")
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return routeOut(Uri.parse(url));
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                offline.setVisibility(isOnline() ? View.GONE : View.VISIBLE);
            }
        });

        // Downloads (CSV export, shared slips) go to the system downloader.
        web.setDownloadListener((url, ua, disposition, mime, len) -> {
            try {
                DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url));
                r.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                r.addRequestHeader("User-Agent", ua);
                ((DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE)).enqueue(r);
                Toast.makeText(this, "Downloading…", Toast.LENGTH_SHORT).show();
            } catch (Exception e) {
                openOutside(Uri.parse(url));
            }
        });

        offline = new TextView(this);
        offline.setText(R.string.offline_message);
        offline.setTextColor(Color.parseColor("#94A3B8"));
        offline.setPadding(48, 0, 48, 0);
        offline.setGravity(android.view.Gravity.CENTER);
        offline.setVisibility(View.GONE);

        root.addView(web);
        root.addView(offline);
        setContentView(root);

        if (isOnline()) {
            web.loadUrl(getString(R.string.app_url));
        } else {
            offline.setVisibility(View.VISIBLE);
            web.loadUrl(getString(R.string.app_url));
        }
    }

    /** Keep Sportykit inside the shell; send everything else to a real browser. */
    private boolean routeOut(Uri uri) {
        String host = uri.getHost() == null ? "" : uri.getHost();
        String scheme = uri.getScheme() == null ? "" : uri.getScheme();
        for (String home : HOME_HOSTS) {
            if (host.equals(home) || host.endsWith("." + home)) return false;
        }
        if (!scheme.startsWith("http")) {
            // tel:, mailto:, whatsapp:, intent: — hand to the OS.
            openOutside(uri);
            return true;
        }
        openOutside(uri);
        return true;
    }

    private void openOutside(Uri uri) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, "No app can open that link.", Toast.LENGTH_SHORT).show();
        }
    }

    private boolean isOnline() {
        try {
            ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            NetworkInfo n = cm == null ? null : cm.getActiveNetworkInfo();
            return n != null && n.isConnected();
        } catch (Exception e) {
            return true;
        }
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) {
            web.goBack();
            return;
        }
        long now = System.currentTimeMillis();
        if (now - lastBack < 2000) {
            super.onBackPressed();
        } else {
            lastBack = now;
            Toast.makeText(this, "Press back again to exit", Toast.LENGTH_SHORT).show();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (offline != null && isOnline()) {
            offline.setVisibility(View.GONE);
        }
    }
}
