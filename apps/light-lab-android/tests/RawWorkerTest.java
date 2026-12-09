package com.dtfgenetics.lightlab;
import java.util.concurrent.*;
public final class RawWorkerTest {
    static void check(boolean b,String m){if(!b)throw new AssertionError(m);}
    public static void main(String[] args)throws Exception{
        RawWorker worker=new RawWorker();
        CountDownLatch entered=new CountDownLatch(1),release=new CountDownLatch(1);
        Thread caller=Thread.currentThread();java.util.concurrent.atomic.AtomicReference<Thread> actual=new java.util.concurrent.atomic.AtomicReference<>();
        check(worker.submit(()->{actual.set(Thread.currentThread());entered.countDown();try{release.await();}catch(InterruptedException e){Thread.currentThread().interrupt();}}),"first submission");
        try{
            check(entered.await(3,TimeUnit.SECONDS),"worker started");
            check(actual.get()!=caller,"background thread");
            check(worker.busy()&&!worker.submit(()->{}),"no queue or overlap");
            check(!worker.submit(null),"reject null");
            worker.close();check(!worker.submit(()->{}),"closed while busy");
        }finally{release.countDown();worker.close();}
        long end=System.nanoTime()+TimeUnit.SECONDS.toNanos(3);
        while(worker.busy()&&System.nanoTime()<end)Thread.sleep(1);
        check(!worker.busy(),"running work releases gate on close");
        check(!worker.submit(()->{}),"reject after shutdown");
        RawWorker second=new RawWorker();CountDownLatch done=new CountDownLatch(1);
        check(second.submit(()->{throw new IllegalStateException("synthetic failure");}),"exception task accepted");
        long deadline=System.nanoTime()+TimeUnit.SECONDS.toNanos(3);
        while(second.busy()&&System.nanoTime()<deadline)Thread.sleep(1);
        check(second.submit(done::countDown),"worker reusable after failure");check(done.await(3,TimeUnit.SECONDS),"second task completes");second.close();
        System.out.println("11 RAW background worker checks passed");
    }
}
