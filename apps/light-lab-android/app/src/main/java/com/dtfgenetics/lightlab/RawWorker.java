package com.dtfgenetics.lightlab;

import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;

/** One bounded background operation. The caller owns all UI and camera state. */
final class RawWorker implements AutoCloseable {
    private final ThreadPoolExecutor executor=new ThreadPoolExecutor(1,1,0L,TimeUnit.MILLISECONDS,
        new ArrayBlockingQueue<>(1),r->{Thread t=new Thread(r,"THC-RAW-analysis");t.setDaemon(true);return t;});
    private final AtomicBoolean busy=new AtomicBoolean();
    boolean submit(Runnable task){
        if(task==null||!busy.compareAndSet(false,true))return false;
        try{
            executor.execute(()->{try{task.run();}finally{busy.set(false);}});
            return true;
        }catch(RejectedExecutionException e){busy.set(false);return false;}
    }
    boolean busy(){return busy.get();}
    @Override public void close(){executor.shutdown();}
}
