package com.kale.muhafizi;
import android.Manifest;
import android.app.Activity;
import android.os.Bundle;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.opengl.GLES11Ext;
import android.opengl.GLES20;
import android.opengl.GLSurfaceView;
import android.net.Uri;
import android.media.Image;
import android.webkit.*;
import android.widget.FrameLayout;
import androidx.webkit.WebViewAssetLoader;
import com.google.ar.core.*;
import java.nio.*;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.*;
import javax.microedition.khronos.egl.EGLConfig;
import javax.microedition.khronos.opengles.GL10;

/** Local game assets over a native ARCore camera. Only matrices and hit points cross the bridge. */
public final class MainActivity extends Activity implements GLSurfaceView.Renderer {
 private final Object lock=new Object();
 private final AtomicBoolean delivering=new AtomicBoolean();
 private WebView web;
 private GLSurfaceView gl;
 private Session session;
 private Anchor anchor;
 private boolean running,requested,installAsked,foreground;
 private volatile boolean depthEnabled=false; private boolean depthSupported=false;
 private volatile int token=-1;
 private long seq=0,lastDelivery=0,lastTimestamp=0,lastPlaneDelivery=0;
 private int texture,program,width=1,height=1;
 private FloatBuffer vertices,uv;
 private static final float[] QUAD={-1,-1,1,-1,-1,1,1,1};
 @Override public void onCreate(Bundle state){
  super.onCreate(state);
  getWindow().getDecorView().setSystemUiVisibility(5894);
  FrameLayout root=new FrameLayout(this);
  gl=new GLSurfaceView(this);gl.setEGLContextClientVersion(2);gl.setPreserveEGLContextOnPause(true);gl.setRenderer(this);
  root.addView(gl,new FrameLayout.LayoutParams(-1,-1));
  web=new WebView(this);web.setBackgroundColor(Color.TRANSPARENT);
  web.getSettings().setJavaScriptEnabled(true);web.getSettings().setDomStorageEnabled(true);
  web.getSettings().setAllowFileAccess(false);web.getSettings().setAllowContentAccess(false);
  web.getSettings().setMediaPlaybackRequiresUserGesture(true);
  WebViewAssetLoader loader=new WebViewAssetLoader.Builder().addPathHandler("/assets/",new WebViewAssetLoader.AssetsPathHandler(this)).build();
  web.setWebViewClient(new WebViewClient(){
   @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
    Uri u=r.getUrl();if(local(u)){WebResourceResponse res=loader.shouldInterceptRequest(u);if(res!=null)return res;}
    return new WebResourceResponse("text/plain","UTF-8",new java.io.ByteArrayInputStream(new byte[0]));
   }
   @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return !local(r.getUrl())||!r.isForMainFrame();}
  });
  web.addJavascriptInterface(new Bridge(),"KaleNative");
  root.addView(web,new FrameLayout.LayoutParams(-1,-1));setContentView(root);
  web.loadUrl("https://appassets.androidplatform.net/assets/index.html");
 }
 private boolean local(Uri u){return "https".equals(u.getScheme())&&"appassets.androidplatform.net".equals(u.getHost())&&u.getPath()!=null&&u.getPath().startsWith("/assets/");}
 private class Bridge {
  @JavascriptInterface public void start(int id){runOnUiThread(()->{if(requested||session!=null)return;token=id;requested=true;installAsked=false;seq=0;lastDelivery=0;lastTimestamp=0;lastPlaneDelivery=0;depthEnabled=false;openSession();});}
  @JavascriptInterface public void setDepth(int id,boolean enabled){if(id==token)depthEnabled=enabled;}
  @JavascriptInterface public void stop(int id){runOnUiThread(()->{if(token==id)closeSession();});}
  @JavascriptInterface public void anchor(int id,String json){
   if(id!=token||json==null||json.length()>300)return;
   try{JSONArray a=new JSONArray(json);if(a.length()!=7)return;
    float[] t=new float[3],q=new float[4];for(int i=0;i<7;i++){float v=(float)a.getDouble(i);if(!Float.isFinite(v))return;if(i<3)t[i]=v;else q[i-3]=v;}
    float norm=0;for(float v:q)norm+=v*v;if(Math.abs(norm-1)>.01)return;
    gl.queueEvent(()->{synchronized(lock){if(id!=token||session==null||!running)return;try{if(anchor!=null)anchor.detach();anchor=session.createAnchor(new Pose(t,q));}catch(Exception e){error(id,"ARCore anchor oluşturulamadı.");}}});
   }catch(Exception ignored){}
  }
 }
 private void openSession(){
  if(!requested||!foreground||running)return;
  if(checkSelfPermission(Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED){requestPermissions(new String[]{Manifest.permission.CAMERA},41);return;}
  try{
   if(ArCoreApk.getInstance().requestInstall(this,!installAsked)==ArCoreApk.InstallStatus.INSTALL_REQUESTED){installAsked=true;return;}
   if(session==null){
    session=new Session(this);Config cfg=new Config(session);cfg.setPlaneFindingMode(Config.PlaneFindingMode.HORIZONTAL);depthSupported=session.isDepthModeSupported(Config.DepthMode.AUTOMATIC);if(depthSupported)cfg.setDepthMode(Config.DepthMode.AUTOMATIC);session.configure(cfg);
   }
   session.resume();synchronized(lock){running=true;}gl.onResume();
  }catch(Exception e){error(token,"ARCore açılamadı: "+e.getClass().getSimpleName());closeSession();}
 }
 @Override public void onRequestPermissionsResult(int r,String[] p,int[] g){super.onRequestPermissionsResult(r,p,g);if(r==41){if(g.length>0&&g[0]==PackageManager.PERMISSION_GRANTED)openSession();else{error(token,"Kamera izni verilmedi.");closeSession();}}}
 @Override protected void onResume(){super.onResume();foreground=true;if(requested)openSession();else gl.onResume();}
 @Override protected void onPause(){
  foreground=false;gl.onPause();synchronized(lock){if(running&&session!=null){running=false;session.pause();}}
  super.onPause();
 }
 private void closeSession(){
  requested=false;gl.onPause();synchronized(lock){if(session!=null){if(anchor!=null){anchor.detach();anchor=null;}if(running)session.pause();session.close();session=null;}running=false;}
 }
 @Override protected void onDestroy(){closeSession();web.removeJavascriptInterface("KaleNative");web.destroy();super.onDestroy();}
 private void error(int id,String message){try{JSONObject p=new JSONObject();p.put("token",id);p.put("error",message);runOnUiThread(()->{if(web!=null&&id==token)web.evaluateJavascript("window.__kaleNativeFrame?.("+p.toString()+")",null);});}catch(Exception ignored){}}
 private static FloatBuffer buffer(float[] a){FloatBuffer b=ByteBuffer.allocateDirect(a.length*4).order(ByteOrder.nativeOrder()).asFloatBuffer();b.put(a).position(0);return b;}
 private static int shader(int type,String text){int s=GLES20.glCreateShader(type);GLES20.glShaderSource(s,text);GLES20.glCompileShader(s);int[] ok=new int[1];GLES20.glGetShaderiv(s,GLES20.GL_COMPILE_STATUS,ok,0);if(ok[0]==0)throw new IllegalStateException(GLES20.glGetShaderInfoLog(s));return s;}
 @Override public void onSurfaceCreated(GL10 unused,EGLConfig config){
  int[] tex=new int[1];GLES20.glGenTextures(1,tex,0);texture=tex[0];GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES,texture);
  for(int p:new int[]{GLES20.GL_TEXTURE_MIN_FILTER,GLES20.GL_TEXTURE_MAG_FILTER})GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES,p,GLES20.GL_LINEAR);
  for(int p:new int[]{GLES20.GL_TEXTURE_WRAP_S,GLES20.GL_TEXTURE_WRAP_T})GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES,p,GLES20.GL_CLAMP_TO_EDGE);
  program=GLES20.glCreateProgram();int vs=shader(GLES20.GL_VERTEX_SHADER,"attribute vec2 a;attribute vec2 b;varying vec2 v;void main(){gl_Position=vec4(a,0.,1.);v=b;}");
  int fs=shader(GLES20.GL_FRAGMENT_SHADER,"#extension GL_OES_EGL_image_external : require\nprecision mediump float;uniform samplerExternalOES cam;varying vec2 v;void main(){gl_FragColor=texture2D(cam,v);}");
  GLES20.glAttachShader(program,vs);GLES20.glAttachShader(program,fs);GLES20.glLinkProgram(program);GLES20.glDeleteShader(vs);GLES20.glDeleteShader(fs);
  vertices=buffer(QUAD);uv=buffer(new float[8]);
 }
 @Override public void onSurfaceChanged(GL10 unused,int w,int h){width=w;height=h;GLES20.glViewport(0,0,w,h);}
 private void drawCamera(Frame frame){
  vertices.position(0);uv.position(0);frame.transformCoordinates2d(Coordinates2d.OPENGL_NORMALIZED_DEVICE_COORDINATES,vertices,Coordinates2d.TEXTURE_NORMALIZED,uv);
  vertices.position(0);uv.position(0);GLES20.glDisable(GLES20.GL_DEPTH_TEST);GLES20.glUseProgram(program);
  GLES20.glActiveTexture(GLES20.GL_TEXTURE0);GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES,texture);
  GLES20.glUniform1i(GLES20.glGetUniformLocation(program,"cam"),0);
  int a=GLES20.glGetAttribLocation(program,"a"),b=GLES20.glGetAttribLocation(program,"b");GLES20.glEnableVertexAttribArray(a);GLES20.glEnableVertexAttribArray(b);
  GLES20.glVertexAttribPointer(a,2,GLES20.GL_FLOAT,false,0,vertices);GLES20.glVertexAttribPointer(b,2,GLES20.GL_FLOAT,false,0,uv);
  GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP,0,4);GLES20.glDisableVertexAttribArray(a);GLES20.glDisableVertexAttribArray(b);
 }
 private JSONObject sampleDepth(Frame frame,double stamp){
  if(!depthEnabled||!depthSupported)return null;
  try(Image d=frame.acquireRawDepthImage16Bits();Image c=frame.acquireRawDepthConfidenceImage()){
   if(d.getWidth()!=c.getWidth()||d.getHeight()!=c.getHeight()||d.getTimestamp()!=c.getTimestamp()||Math.abs(frame.getTimestamp()-d.getTimestamp())>100000000L)return null;
   final int w=32,h=24;float[] in=new float[w*h*2],out=new float[in.length];for(int y=0;y<h;y++)for(int x=0;x<w;x++){int i=(y*w+x)*2;in[i]=(x+.5f)/w;in[i+1]=(y+.5f)/h;}
   FloatBuffer source=buffer(in),target=buffer(out);frame.transformCoordinates2d(Coordinates2d.VIEW_NORMALIZED,source,Coordinates2d.TEXTURE_NORMALIZED,target);
   Image.Plane dp=d.getPlanes()[0],cp=c.getPlanes()[0];ByteBuffer db=dp.getBuffer().order(ByteOrder.LITTLE_ENDIAN),cb=cp.getBuffer();
   JSONArray mm=new JSONArray();
   for(int i=0;i<w*h;i++){float u=target.get(i*2),v=target.get(i*2+1);int value=0;
    if(u>=0&&u<1&&v>=0&&v<1){int x=(int)(u*d.getWidth()),y=(int)(v*d.getHeight());int di=y*dp.getRowStride()+x*dp.getPixelStride(),ci=y*cp.getRowStride()+x*cp.getPixelStride();
     if(di+1<db.limit()&&ci<cb.limit()&&(cb.get(ci)&255)>=128){int z=db.getShort(di)&65535;if(z>=100&&z<=12000)value=z;}
    }mm.put(value);
   }
   return new JSONObject().put("width",w).put("height",h).put("timestamp",stamp).put("mm",mm);
  }catch(Exception unavailable){return null;}
 }
 private static JSONArray arr(float[] a)throws JSONException{JSONArray j=new JSONArray();for(float x:a)j.put((double)x);return j;}
 @Override public void onDrawFrame(GL10 unused){
  GLES20.glClearColor(0,0,0,1);GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT);
  synchronized(lock){
   if(!running||session==null)return;
   try{
    session.setCameraTextureName(texture);session.setDisplayGeometry(getWindowManager().getDefaultDisplay().getRotation(),width,height);
    Frame f=session.update();if(f.getTimestamp()!=0)drawCamera(f);
    long now=android.os.SystemClock.uptimeMillis();if(f.getTimestamp()<=lastTimestamp||now-lastDelivery<33||!delivering.compareAndSet(false,true))return;lastDelivery=now;lastTimestamp=f.getTimestamp();
    JSONObject p=new JSONObject();int id=token;p.put("token",id);p.put("seq",++seq);p.put("version",1);p.put("timestamp",f.getTimestamp()/1000000.0);p.put("viewport",new JSONArray().put(width).put(height));p.put("depthSupported",depthSupported);
    Camera cam=f.getCamera();boolean tracked=cam.getTrackingState()==TrackingState.TRACKING;p.put("tracking",tracked);
    if(tracked){
     float[] view=new float[16],proj=new float[16];cam.getViewMatrix(view,0);cam.getProjectionMatrix(proj,0,.01f,30f);p.put("view",arr(view));p.put("projection",arr(proj));JSONObject depth=sampleDepth(f,f.getTimestamp()/1000000.0);if(depth!=null)p.put("depth",depth);
     if(now-lastPlaneDelivery>=300){JSONArray planes=new JSONArray();for(Plane plane:session.getAllTrackables(Plane.class)){
      if(planes.length()>=16)break;if(plane.getType()!=Plane.Type.HORIZONTAL_UPWARD_FACING||plane.getTrackingState()!=TrackingState.TRACKING||plane.getSubsumedBy()!=null)continue;
      FloatBuffer polygon=plane.getPolygon();int n=polygon.remaining()/2;if(n<3||n>128)continue;JSONArray poly=new JSONArray();while(polygon.remaining()>=2)poly.put(new JSONArray().put((double)polygon.get()).put((double)polygon.get()));
      float[] pm=new float[16];plane.getCenterPose().toMatrix(pm,0);planes.put(new JSONObject().put("id",Integer.toHexString(plane.hashCode())).put("pose",arr(pm)).put("poly",poly));
     }p.put("planes",planes);lastPlaneDelivery=now;}
     if(anchor==null)for(HitResult hit:f.hitTest(width*.5f,height*.5f)){
      Trackable tr=hit.getTrackable();if(tr instanceof Plane){Plane plane=(Plane)tr;if(plane.getType()==Plane.Type.HORIZONTAL_UPWARD_FACING&&plane.getTrackingState()==TrackingState.TRACKING&&plane.isPoseInPolygon(hit.getHitPose())){p.put("hit",arr(hit.getHitPose().getTranslation()));break;}}
     }
     if(anchor!=null&&anchor.getTrackingState()==TrackingState.TRACKING){float[] mat=new float[16];anchor.getPose().toMatrix(mat,0);p.put("anchor",arr(mat));}
    }
    String js="window.__kaleNativeFrame?.("+p.toString()+")";
    runOnUiThread(()->{if(id!=token||!requested){delivering.set(false);return;}web.evaluateJavascript(js,v->delivering.set(false));});
   }catch(Exception e){delivering.set(false);error(token,"ARCore takip hatası: "+e.getClass().getSimpleName());}
  }
 }
}
