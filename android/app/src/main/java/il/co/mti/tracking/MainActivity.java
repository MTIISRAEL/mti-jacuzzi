package il.co.mti.tracking;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Message;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.webkit.*;
import android.widget.Toast;
import androidx.core.content.FileProvider;
import androidx.credentials.*;
import androidx.credentials.exceptions.*;
import com.google.android.gms.auth.api.signin.*;
import com.google.android.gms.common.api.ApiException;
import com.google.android.libraries.identity.googleid.*;
import java.io.File;
import org.json.JSONObject;

/** Shows the MTI tracking system (app.mti-israel.co.il) and nothing else: no address bar, and no other site opens in here. */
public class MainActivity extends Activity {
  static final String HOST = "app.mti-israel.co.il", HOME = "https://" + HOST + "/";
  static final int FILES = 1, SIGN = 2, CAM_WEB = 3, CAM_FILE = 4;
  WebView web;
  ValueCallback<Uri[]> files; WebChromeClient.FileChooserParams fileParams; Uri photo;
  PermissionRequest camAsk;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    web = new WebView(this);
    setContentView(web);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setSupportMultipleWindows(true);
    s.setJavaScriptCanOpenWindowsAutomatically(true); s.setAllowFileAccess(false); s.setAllowContentAccess(false);
    s.setMediaPlaybackRequiresUserGesture(false); s.setTextZoom(100);
    s.setUserAgentString(s.getUserAgentString() + " MTIApp/1");
    web.addJavascriptInterface(new Bridge(), "MTIApp");
    web.setWebViewClient(new Client());
    web.setWebChromeClient(new Chrome());
    if (b == null || web.restoreState(b) == null) web.loadUrl(HOME);
  }
  @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); web.saveState(b); }
  @Override protected void onPause() { super.onPause(); CookieManager.getInstance().flush(); }

  /** Back closes what is open in the system (a sketch, a dialog, an order); on the main screen it leaves the app. */
  @Override public void onBackPressed() {
    web.evaluateJavascript("!!(window.MTIBack && window.MTIBack())", r -> { if (!"true".equals(r)) moveTaskToBack(true); });
  }

  static boolean ours(Uri u) { return "https".equals(u.getScheme()) && HOST.equals(u.getHost()); }

  /** true: handled here (or refused); false: our own page, load it. */
  boolean route(Uri u) {
    if (ours(u)) return false;
    String sc = u.getScheme() == null ? "" : u.getScheme(), h = u.getHost() == null ? "" : u.getHost();
    if (sc.equals("tel")) return go(new Intent(Intent.ACTION_DIAL, u), null);
    if (sc.equals("sms") || sc.equals("smsto") || sc.equals("mailto")) return go(new Intent(Intent.ACTION_SENDTO, u), null);
    if (h.equals("wa.me") || h.equals("api.whatsapp.com")) {
      for (String p : new String[] { "com.whatsapp", "com.whatsapp.w4b" }) if (tryGo(new Intent(Intent.ACTION_VIEW, u).setPackage(p))) return true;
      toast("וואטסאפ לא מותקן בטלפון"); return true;
    }
    if (h.equals("waze.com") || h.endsWith(".waze.com")) return go(new Intent(Intent.ACTION_VIEW, u).setPackage("com.waze"), "Waze לא מותקן בטלפון");
    toast("האפליקציה פותחת רק את המערכת של MTI"); return true;
  }
  boolean tryGo(Intent i) { try { startActivity(i); return true; } catch (ActivityNotFoundException | SecurityException e) { return false; } }
  boolean go(Intent i, String no) { if (!tryGo(i)) toast(no == null ? "אין בטלפון אפליקציה מתאימה" : no); return true; }
  void toast(String t) { Toast.makeText(this, t, Toast.LENGTH_LONG).show(); }
  void js(String code) { runOnUiThread(() -> web.evaluateJavascript(code, null)); }

  class Client extends WebViewClient {
    @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return r.isForMainFrame() && route(r.getUrl()); }
    @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) { if (r.isForMainFrame()) offline(v); }
    @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { recreate(); return true; }
    void offline(WebView v) {
      v.loadDataWithBaseURL(HOME, "<!doctype html><html lang=he dir=rtl><meta name=viewport content='width=device-width,initial-scale=1'><body style='font:18px sans-serif;text-align:center;padding:30vh 24px 0;color:#16323a'>"
        + "<b style='font-size:22px'>אין חיבור למערכת</b><p>בדקו שיש קליטה או WiFi.</p><button onclick=\"location.replace('" + HOME + "')\" style='font:inherit;padding:14px 32px;border:0;border-radius:12px;background:#0b6e7c;color:#fff'>לנסות שוב</button>", "text/html", "utf-8", HOME);
    }
  }

  class Chrome extends WebChromeClient {
    /** Links that would open a new tab: find out where to, then treat them like any other link. */
    @Override public boolean onCreateWindow(WebView v, boolean dialog, boolean gesture, Message m) {
      WebView t = new WebView(MainActivity.this);
      t.setWebViewClient(new WebViewClient() {
        @Override public boolean shouldOverrideUrlLoading(WebView x, WebResourceRequest r) { Uri u = r.getUrl(); if (!route(u)) web.loadUrl(u.toString()); x.post(x::destroy); return true; }
      });
      ((WebView.WebViewTransport) m.obj).setWebView(t); m.sendToTarget(); return true;
    }
    @Override public void onPermissionRequest(PermissionRequest r) {
      runOnUiThread(() -> {
        boolean cam = false; for (String x : r.getResources()) cam |= PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(x);
        if (!cam || !ours(r.getOrigin())) { r.deny(); return; }
        if (hasCam()) r.grant(new String[] { PermissionRequest.RESOURCE_VIDEO_CAPTURE });
        else { camAsk = r; requestPermissions(new String[] { Manifest.permission.CAMERA }, CAM_WEB); }
      });
    }
    @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
      if (files != null) files.onReceiveValue(null);
      files = cb; fileParams = p;
      if (p.isCaptureEnabled() && !hasCam()) requestPermissions(new String[] { Manifest.permission.CAMERA }, CAM_FILE); else pick();
      return true;
    }
  }
  boolean hasCam() { return checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED; }

  void pick() {
    photo = null;
    Intent gallery = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, fileParams.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE);
    Intent chooser = Intent.createChooser(gallery, "תמונה");
    if (hasCam()) try {
      File d = new File(getCacheDir(), "photos"); d.mkdirs();
      photo = FileProvider.getUriForFile(this, "il.co.mti.tracking.files", File.createTempFile("p", ".jpg", d));
      chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[] { new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, photo).addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION) });
    } catch (Exception e) { photo = null; }
    try { startActivityForResult(chooser, FILES); } catch (ActivityNotFoundException e) { files.onReceiveValue(null); files = null; }
  }

  @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) {
    if (code == CAM_FILE && files != null) pick();
    if (code == CAM_WEB && camAsk != null) { if (hasCam()) camAsk.grant(new String[] { PermissionRequest.RESOURCE_VIDEO_CAPTURE }); else camAsk.deny(); camAsk = null; }
  }

  @Override protected void onActivityResult(int code, int res, Intent d) {
    super.onActivityResult(code, res, d);
    if (code == SIGN) {
      try { GoogleSignInAccount a = GoogleSignIn.getSignedInAccountFromIntent(d).getResult(ApiException.class); token(a.getIdToken()); }
      catch (ApiException e) { fail(e.getStatusCode() == 12501 ? "cancel" : "google-" + e.getStatusCode()); }
    }
    if (code == FILES && files != null) {
      Uri[] out = null;
      if (res == RESULT_OK) {
        if (d != null && d.getClipData() != null) { out = new Uri[d.getClipData().getItemCount()]; for (int i = 0; i < out.length; i++) out[i] = d.getClipData().getItemAt(i).getUri(); }
        else if (d != null && d.getData() != null) out = new Uri[] { d.getData() };
        else if (photo != null) out = new Uri[] { photo };
      }
      files.onReceiveValue(out); files = null;
    }
  }

  // ---------- sign-in: Google's own account picker on the phone (Google does not allow its web sign-in inside an app) ----------
  void token(String t) { if (t == null) fail("no-token"); else js("window.MTISignedIn && window.MTISignedIn(" + JSONObject.quote(t) + ")"); }
  void fail(String c) { js("window.MTISignFailed && window.MTISignFailed(" + JSONObject.quote(c) + ")"); }
  void signIn(String clientId) {
    GetCredentialRequest q = new GetCredentialRequest.Builder().addCredentialOption(new GetSignInWithGoogleOption.Builder(clientId).build()).build();
    CredentialManager.create(this).getCredentialAsync(this, q, new CancellationSignal(), getMainExecutor0(), new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
      @Override public void onResult(GetCredentialResponse r) {
        Credential c = r.getCredential();
        if (c instanceof CustomCredential && GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(c.getType())) token(GoogleIdTokenCredential.createFrom(c.getData()).getIdToken()); else fail("type");
      }
      @Override public void onError(GetCredentialException e) {
        if (e instanceof GetCredentialCancellationException) { fail("cancel"); return; }
        GoogleSignInOptions o = new GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN).requestEmail().requestIdToken(clientId).build(); // the older picker, for phones without the new one
        try { startActivityForResult(GoogleSignIn.getClient(MainActivity.this, o).getSignInIntent(), SIGN); } catch (RuntimeException x) { fail("no-google"); }
      }
    });
  }
  java.util.concurrent.Executor getMainExecutor0() { return r -> runOnUiThread(r); }

  class Bridge {
    @JavascriptInterface public void signIn(String clientId) { runOnUiThread(() -> MainActivity.this.signIn(clientId)); }
    @JavascriptInterface public void signOut() {
      runOnUiThread(() -> GoogleSignIn.getClient(MainActivity.this, GoogleSignInOptions.DEFAULT_SIGN_IN).signOut());
    }
    @JavascriptInterface public void print(String title) {
      runOnUiThread(() -> ((PrintManager) getSystemService(Context.PRINT_SERVICE)).print(title, web.createPrintDocumentAdapter(title), new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build()));
    }
  }
}
