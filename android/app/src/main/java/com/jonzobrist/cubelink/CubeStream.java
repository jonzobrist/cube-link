package com.jonzobrist.cubelink;

import android.bluetooth.*;
import android.content.Context;
import com.whitestein.securestorage.PasswordStorageHelper;
import org.json.JSONObject;
import java.util.*;
import java.util.concurrent.*;
import java.security.MessageDigest;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

// An optional Bluetooth display. Never block capture or recognition on the radio.
final class CubeStream extends BluetoothGattCallback {
    private static UUID uuid(int suffix) {
        return UUID.fromString("2bdc504"+suffix+"-0698-4264-a0dc-1114db55cb12");
    }
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final BlockingQueue<byte[]> results=new LinkedBlockingQueue<>();
    private final BlockingQueue<byte[]> latest=new ArrayBlockingQueue<>(1);
    private volatile BluetoothGatt gatt;
    private volatile boolean closed;

    CubeStream(Context context) {
        worker.execute(()->{
            try {
                PasswordStorageHelper store=new PasswordStorageHelper(context);
                JSONObject owner=new JSONObject(new String(store.getData("owner"),"UTF-8"));
                String address=owner.getString("address");
                BluetoothDevice device=context.getSystemService(BluetoothManager.class).getAdapter().getRemoteDevice(address);
                if(closed) return;
                gatt=device.connectGatt(context,false,this,BluetoothDevice.TRANSPORT_LE);
                await();
                BluetoothGattService service=gatt.getService(uuid(0));
                BluetoothGattCharacteristic nonce=service.getCharacteristic(uuid(2)), control=service.getCharacteristic(uuid(1));
                Mac mac=Mac.getInstance("HmacSHA256");
                mac.init(new SecretKeySpec(unhex(owner.getString("key")),"HmacSHA256"));
                boolean synced=false;
                while(!closed) {
                    byte[] body=latest.take();
                    if(!gatt.readCharacteristic(nonce)) break;
                    byte[] challenge=await();
                    if(challenge.length!=16 || challenge[0]!=1) break;
                    if(!synced && challenge[1]==67 && challenge[2]==76 && (challenge[3]==53 || challenge[3]==54)) {
                        long t=System.currentTimeMillis()/1000;
                        if(t>=0x60000000L && t<0xa0000000L)
                            body=new byte[]{(byte)(t>>>24),(byte)(t>>>16),(byte)(t>>>8),(byte)t};
                        synced=true;
                    }
                    byte[] packet=Arrays.copyOf(body,20);
                    System.arraycopy(tag(mac,1,challenge,body),0,packet,4,16);
                    control.setValue(packet);
                    if(!gatt.writeCharacteristic(control)) break;
                    await();
                    if(!gatt.readCharacteristic(control) ||
                        !MessageDigest.isEqual(await(),tag(mac,2,challenge,body))) break;
                }
            } catch(Exception unavailable) {
                // Dictation works without a paired or powered cube.
            } finally {
                closed=true;
                if(gatt!=null) gatt.close();
                worker.shutdown();
            }
        });
    }

    static byte[] unhex(String s) {
        byte[] out=new byte[s.length()/2];
        for(int i=0;i<out.length;i++) out[i]=(byte)Integer.parseInt(s.substring(i*2,i*2+2),16);
        return out;
    }
    static byte[] tag(Mac mac,int domain,byte[] nonce,byte[] body) {
        mac.update((byte)domain);
        mac.update(nonce);
        return Arrays.copyOf(mac.doFinal(body),16);
    }
    private byte[] await() throws Exception {
        byte[] r=results.poll(4,TimeUnit.SECONDS);
        if(r==null || closed) throw new TimeoutException();
        return r;
    }
    public void onConnectionStateChange(BluetoothGatt g,int status,int state) {
        if(state==BluetoothProfile.STATE_CONNECTED && !closed) g.discoverServices();
        else if(state==BluetoothProfile.STATE_DISCONNECTED) close();
    }
    public void onServicesDiscovered(BluetoothGatt g,int status) {
        if(status==0) results.offer(new byte[0]); else close();
    }
    public void onCharacteristicRead(BluetoothGatt g,BluetoothGattCharacteristic c,int status) {
        if(status==0) results.offer(c.getValue().clone()); else close();
    }
    public void onCharacteristicWrite(BluetoothGatt g,BluetoothGattCharacteristic c,int status) {
        if(status==0) results.offer(new byte[0]); else close();
    }
    void close() {closed=true; worker.shutdownNow();}

    // Goertzel filters across the English speech range. One level per column.
    void audio(short[] pcm,int end) {
        if(closed) return;
        int packed=levels(pcm,end);
        latest.poll();
        latest.offer(new byte[]{(byte)(packed>>>24),(byte)(packed>>>16),(byte)(packed>>>8),(byte)packed});
    }
    static int levels(short[] pcm,int end) {
        int packed=10;
        for(int freq:new int[]{125,250,500,875,1500,2500,4000}) {
            double coeff=2*Math.cos(2*Math.PI*freq/16000),a=0,b=0;
            for(int i=end-512;i<end;i++) {
                double next=pcm[i]+coeff*a-b;
                b=a;
                a=next;
            }
            double db=10*Math.log10(1+(a*a+b*b-coeff*a*b)/(512*512));
            packed=(packed<<4)|Math.min(15,Math.max(0,(int)((db-12)*.38)));
        }
        return packed;
    }
}
