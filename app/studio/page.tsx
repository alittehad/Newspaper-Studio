"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import VideoTrimmer from "../components/VideoTrimmer";
import { consumeVideoCredit, refundVideoCredit } from "../admin/actions";
type Channel = { id: string; title: string; thumbnail?: string; subscribers?: string; views?: string; videos?: string };
type ChannelState = { connected: boolean; channel?: Channel | null; error?: string };
export default function Home() {
  const [channel,setChannel]=useState<ChannelState>({connected:false}); const [checking,setChecking]=useState(true);
  const [title,setTitle]=useState(""); const [description,setDescription]=useState(""); const [tags,setTags]=useState(""); const [privacy,setPrivacy]=useState("public"); const [scheduleAt,setScheduleAt]=useState("");
  const [video,setVideo]=useState<File|null>(null); const [uploading,setUploading]=useState(false); const [voiceover,setVoiceover]=useState<File|null>(null); const [recordingVoice,setRecordingVoice]=useState(false); const voiceRecorderRef=useRef<MediaRecorder|null>(null); const voiceChunksRef=useRef<Blob[]>([]); const voiceStreamRef=useRef<MediaStream|null>(null); const [scriptTopic,setScriptTopic]=useState(""); const [scriptLanguage,setScriptLanguage]=useState("Hindi"); const [scriptTone,setScriptTone]=useState("समाचार"); const [scriptText,setScriptText]=useState(""); const [thumbHeadline,setThumbHeadline]=useState(""); const [thumbSubline,setThumbSubline]=useState("पूरी खबर देखें"); const canvasRef=useRef<HTMLCanvasElement>(null); const [progress,setProgress]=useState(0); const [generatingVideo,setGeneratingVideo]=useState(false); const [aiGenerating,setAiGenerating]=useState(false); const [message,setMessage]=useState(""); const [error,setError]=useState(""); const fileRef=useRef<HTMLInputElement>(null);
  async function refreshChannel(){setChecking(true);try{const r=await fetch("/api/youtube/status",{cache:"no-store"});const d=await r.json();setChannel(d);if(d.error)setError(d.error);}catch{setChannel({connected:false});}finally{setChecking(false);}}
  useEffect(()=>{refreshChannel();const p=new URLSearchParams(window.location.search);if(p.get("youtube_connected"))setMessage("YouTube चैनल सफलतापूर्वक कनेक्ट हो गया।");if(p.get("youtube_error"))setError("YouTube कनेक्शन पूरा नहीं हुआ। Google OAuth सेटिंग जाँचें।");if(p.has("youtube_connected")||p.has("youtube_error"))window.history.replaceState({},"","/studio");},[]);
  useEffect(()=>{drawThumbnail();},[thumbHeadline,thumbSubline]);
  function chooseVideo(file?:File){setError("");setMessage("");setProgress(0);if(!file){setVideo(null);return;}if(!file.type.startsWith("video/")){setVideo(null);if(fileRef.current)fileRef.current.value="";setError("कृपया मान्य वीडियो फाइल चुनें।");return;}setVideo(file);if(!title.trim())setTitle(file.name.replace(/\.[^.]+$/,"").replace(/[_-]+/g," "));}
  async function createScript(){
    const topic=scriptTopic.trim();
    if(!topic){setError("पहले वीडियो का विषय लिखें।");return;}
    setAiGenerating(true);setError("");setMessage("AI आपकी स्क्रिप्ट तैयार कर रहा है…");
    try{
      const response=await fetch("/api/ai/script",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({topic,language:scriptLanguage,tone:scriptTone})});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||"AI स्क्रिप्ट नहीं बना पाया।");
      setScriptText(data.script||"");
      setTitle(data.title||topic.slice(0,100));
      setDescription(data.description||"");
      setTags(Array.isArray(data.tags)?data.tags.join(", "):"");
      setThumbHeadline(data.thumbnailHeadline||topic.slice(0,55));
      setThumbSubline(data.thumbnailSubline||"पूरी खबर देखें");
      setMessage("AI स्क्रिप्ट और YouTube विवरण तैयार हैं। खबर के तथ्य जाँचकर ही प्रकाशित करें।");
    }catch(err){setError(err instanceof Error?err.message:"AI स्क्रिप्ट तैयार नहीं हो पाई।");setMessage("");}
    finally{setAiGenerating(false);}
  }
  function previewVoice(){
    const textToSpeak=scriptText.trim();
    if(!textToSpeak){setError("पहले स्क्रिप्ट ड्राफ्ट बनाएं या लिखें।");return;}
    if(typeof window==="undefined"||!("speechSynthesis" in window)){setError("इस ब्राउज़र में आवाज़ पढ़ने की सुविधा उपलब्ध नहीं है।");return;}
    window.speechSynthesis.cancel();
    const utterance=new SpeechSynthesisUtterance(textToSpeak);
    utterance.lang=scriptLanguage==="Urdu"?"ur-PK":scriptLanguage==="English"?"en-IN":"hi-IN";
    utterance.rate=0.95;utterance.pitch=1;
    utterance.onstart=()=>setMessage("ब्राउज़र में स्क्रिप्ट की आवाज़ सुनाई जा रही है।");
    utterance.onerror=()=>setError("आवाज़ चलाने में समस्या आई।");
    utterance.onend=()=>setMessage("आवाज़ का प्रीव्यू पूरा हुआ।");
    window.speechSynthesis.speak(utterance);
  }
  function stopVoice(){if(typeof window!=="undefined"&&"speechSynthesis" in window){window.speechSynthesis.cancel();setMessage("आवाज़ रोक दी गई।");}}
  async function startVoiceRecording(){
    if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==="undefined"){setError("इस ब्राउज़र में माइक्रोफोन रिकॉर्डिंग उपलब्ध नहीं है। Chrome या Edge इस्तेमाल करें।");return;}
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:true});
      const mimeType=["audio/webm;codecs=opus","audio/webm","audio/mp4"].find(type=>MediaRecorder.isTypeSupported(type));
      const recorder=mimeType?new MediaRecorder(stream,{mimeType}):new MediaRecorder(stream);
      voiceChunksRef.current=[];
      recorder.ondataavailable=event=>{if(event.data.size)voiceChunksRef.current.push(event.data);};
      recorder.onerror=()=>{setError("आवाज़ रिकॉर्ड नहीं हो पाई। माइक्रोफोन अनुमति जाँचें।");setRecordingVoice(false);stream.getTracks().forEach(track=>track.stop());};
      recorder.onstop=()=>{
        const blob=new Blob(voiceChunksRef.current,{type:recorder.mimeType||"audio/webm"});
        if(blob.size>0)setVoiceover(new File([blob],"hindi-voiceover"+(blob.type.includes("mp4")?".m4a":".webm"),{type:blob.type}));
        stream.getTracks().forEach(track=>track.stop());
        voiceStreamRef.current=null;
        setRecordingVoice(false);
        setMessage(blob.size>0?"आपकी आवाज़ रिकॉर्ड हो गई। अब इसे वीडियो में जोड़ सकते हैं।":"रिकॉर्डिंग खाली है। फिर कोशिश करें।");
      };
      voiceRecorderRef.current=recorder;voiceStreamRef.current=stream;recorder.start();
      setRecordingVoice(true);setError("");setMessage("अपनी स्क्रिप्ट पढ़कर बोलें। पूरा होने पर रिकॉर्डिंग रोकें।");
    }catch(err){setError(err instanceof Error?err.message:"माइक्रोफोन की अनुमति नहीं मिली।");}
  }
  function stopVoiceRecording(){if(voiceRecorderRef.current&&voiceRecorderRef.current.state!=="inactive")voiceRecorderRef.current.stop();}
  function chooseVoiceover(file?:File){setError("");if(!file){setVoiceover(null);return;}if(!file.type.startsWith("audio/")){setError("कृपया MP3, WAV, M4A या WebM ऑडियो फाइल चुनें।");return;}setVoiceover(file);setMessage("आवाज़ की फाइल तैयार है। इसे वीडियो में जोड़ा जाएगा।");}
  async function createAutoVideo(){
    const topic=scriptTopic.trim();
    if(!topic){setError("पहले वीडियो का विषय लिखें।");return;}
    if(typeof MediaRecorder==="undefined"){setError("इस ब्राउज़र में वीडियो रिकॉर्डिंग समर्थित नहीं है। Chrome या Edge का नया संस्करण इस्तेमाल करें।");return;}
    const canvas=document.createElement("canvas");canvas.width=1280;canvas.height=720;
    const ctx=canvas.getContext("2d");if(!ctx){setError("वीडियो कैनवास शुरू नहीं हो पाया।");return;}
    const scriptParts=scriptText.split(/\n+/).map(part=>part.replace(/^\[[^\]]+\]$/,"").trim()).filter(part=>part.length>25);
    const sceneBodies=scriptParts.length?scriptParts.slice(0,5):[
      topic,topic+" से जुड़ी मुख्य जानकारी और घटनाक्रम।",
      "इस विषय से जुड़े तथ्य, तारीख और संबंधित पक्षों के बयान।",
      "इसका आम लोगों और स्थानीय क्षेत्र पर क्या प्रभाव पड़ सकता है?",
      "अधिक जानकारी और पुष्टि के लिए जुड़े रहें।"
    ];
    const headings=["आज की बड़ी खबर","मुख्य जानकारी","जरूरी तथ्य","जनता पर असर","ZARA NEWS STUDIO UPDATE"];
    const scenes=sceneBodies.map((body,index)=>({heading:headings[index]||"ZARA NEWS STUDIO UPDATE",body}));
    let stream:MediaStream|null=null;let audioContext:AudioContext|null=null;let audioUrl:string|undefined;
    let audioElement:HTMLAudioElement|null=null;
    let reservedCreditReference:string|null=null;
    setGeneratingVideo(true);setError("");setMessage(voiceover?"आवाज़ और न्यूज़ स्लाइड वाला वीडियो तैयार हो रहा है…":"वीडियो तैयार हो रहा है…");
    try{
      const creditReservation=await consumeVideoCredit();
      if(!creditReservation.ok || !creditReservation.reference) throw new Error(creditReservation.message || "वीडियो क्रेडिट उपलब्ध नहीं है।");
      reservedCreditReference=creditReservation.reference;
      let audioDestination:MediaStreamAudioDestinationNode|null=null;
      if(voiceover){
        audioUrl=URL.createObjectURL(voiceover);
        audioElement=new Audio(audioUrl);audioElement.preload="auto";
        await new Promise<void>((resolve,reject)=>{
          audioElement!.onloadedmetadata=()=>resolve();
          audioElement!.onerror=()=>reject(new Error("ऑडियो फाइल पढ़ी नहीं जा सकी। MP3 या WAV फाइल इस्तेमाल करें।"));
          audioElement!.load();
        });
        if(!Number.isFinite(audioElement.duration)||audioElement.duration<=0)throw new Error("ऑडियो की अवधि पढ़ी नहीं जा सकी।");
        audioContext=new AudioContext();
        const source=audioContext.createMediaElementSource(audioElement);
        audioDestination=audioContext.createMediaStreamDestination();
        source.connect(audioDestination);
      }
      stream=canvas.captureStream(24);
      const outputStream=new MediaStream([...stream.getVideoTracks(),...(audioDestination?.stream.getAudioTracks()||[])]);
      const mimeType=["video/webm;codecs=vp9,opus","video/webm;codecs=vp8,opus","video/webm;codecs=vp9","video/webm;codecs=vp8","video/webm"].find(type=>MediaRecorder.isTypeSupported(type));
      if(!mimeType)throw new Error("इस ब्राउज़र में WebM रिकॉर्डिंग समर्थित नहीं है।");
      const recorder=new MediaRecorder(outputStream,{mimeType,videoBitsPerSecond:2500000});
      const chunks:BlobPart[]=[];
      recorder.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};
      const sceneDuration=audioElement?Math.max(1000,Math.ceil(audioElement.duration*1000/scenes.length)):5000;
      const total=sceneDuration*scenes.length;
      const draw=()=>{
        const elapsed=Date.now()-started;const index=Math.min(scenes.length-1,Math.floor(elapsed/sceneDuration));const scene=scenes[index];
        const g=ctx.createLinearGradient(0,0,1280,720);g.addColorStop(0,"#101827");g.addColorStop(1,"#7f1d2d");ctx.fillStyle=g;ctx.fillRect(0,0,1280,720);
        ctx.fillStyle="#dc263d";ctx.fillRect(0,0,1280,92);ctx.fillStyle="#fff";ctx.font="bold 42px Arial";ctx.fillText("ZARA NEWS STUDIO",54,62);
        ctx.fillStyle="#facc15";ctx.fillRect(55,145,14,420);ctx.fillStyle="#fff";ctx.font="bold 68px Arial";ctx.fillText(scene.heading,100,245);
        ctx.font="bold 48px Arial";const words=scene.body.split(/\s+/);const lines:string[]=[];let line="";
        for(const word of words){const test=line?line+" "+word:word;if(ctx.measureText(test).width>1050&&line){lines.push(line);line=word;}else line=test;}if(line)lines.push(line);
        lines.slice(0,4).forEach((value,index)=>ctx.fillText(value,100,345+index*68));
        ctx.fillStyle="#facc15";ctx.fillRect(0,650,1280,70);ctx.fillStyle="#111827";ctx.font="bold 30px Arial";ctx.fillText("खबर की पुष्टि करें • ZARA NEWS STUDIO",48,696);
        if(elapsed<total)requestAnimationFrame(draw);
      };
      const started=Date.now();draw();
      await new Promise<void>((resolve,reject)=>{
        recorder.onerror=()=>reject(new Error("वीडियो रिकॉर्डिंग में समस्या आई।"));
        recorder.onstop=()=>resolve();
        recorder.start(250);
        const finish=()=>{if(recorder.state!=="inactive")recorder.stop();};
        if(audioElement&&audioContext){
          audioContext.resume().then(()=>audioElement!.play()).catch(()=>reject(new Error("ऑडियो प्ले नहीं हो पाया।")));
        }
        window.setTimeout(finish,total+1000);
      });
      const blob=new Blob(chunks,{type:mimeType});
      if(blob.size<1000)throw new Error("वीडियो फाइल खाली बनी। फिर कोशिश करें।");
      const file=new File([blob],"zara-news-video.webm",{type:"video/webm"});
      chooseVideo(file);setTitle(topic.slice(0,100));
      if(!description.trim())setDescription("इस वीडियो में "+topic+" से जुड़ी जानकारी दी गई है। प्रकाशित करने से पहले सभी तथ्यों की पुष्टि करें।");
      setMessage(voiceover?"आवाज़ सहित वीडियो तैयार है। अब शीर्षक/विवरण जाँचें और YouTube पर अपलोड करें।":"वीडियो तैयार है। इसमें आवाज़ नहीं है; अपनी आवाज़ रिकॉर्ड या अपलोड करके फिर बनाएँ।");
      document.getElementById("upload")?.scrollIntoView({behavior:"smooth",block:"start"});
    }catch(err){
      if(reservedCreditReference){
        const refund=await refundVideoCredit(reservedCreditReference);
        setError((err instanceof Error?err.message:"वीडियो तैयार नहीं हो पाया।")+(refund.ok?" क्रेडिट वापस कर दिया गया।":" क्रेडिट वापसी की जाँच Admin से कराएँ: "+refund.message));
      } else setError(err instanceof Error?err.message:"वीडियो तैयार नहीं हो पाया।");
    }
    finally{
      setGeneratingVideo(false);
      stream?.getTracks().forEach(track=>track.stop());
      if(audioContext)await audioContext.close().catch(()=>undefined);
      if(audioUrl)URL.revokeObjectURL(audioUrl);
    }
  }
  function drawThumbnail(){const canvas=canvasRef.current;if(!canvas){return;}const ctx=canvas.getContext("2d");if(!ctx)return;const g=ctx.createLinearGradient(0,0,1280,720);g.addColorStop(0,"#111827");g.addColorStop(1,"#8f1728");ctx.fillStyle=g;ctx.fillRect(0,0,1280,720);ctx.fillStyle="#e11d36";ctx.fillRect(0,0,1280,100);ctx.fillStyle="#fff";ctx.font="bold 48px Arial";ctx.fillText("NEWS UPDATE",60,66);ctx.fillStyle="#facc15";ctx.fillRect(60,145,18,420);ctx.fillStyle="#fff";ctx.font="bold 76px Arial";const words=(thumbHeadline.trim()||"आज की बड़ी खबर").split(/\s+/);const lines:string[]=[];let line="";for(const word of words){const test=line?line+" "+word:word;if(ctx.measureText(test).width>1080&&line){lines.push(line);line=word;}else line=test;}if(line)lines.push(line);lines.slice(0,3).forEach((v,i)=>ctx.fillText(v,105,260+i*105));ctx.fillStyle="#facc15";ctx.font="bold 38px Arial";ctx.fillText(thumbSubline.slice(0,55),105,625);}
  function downloadThumbnail(){drawThumbnail();const canvas=canvasRef.current;if(!canvas)return;const a=document.createElement("a");a.href=canvas.toDataURL("image/png");a.download="youtube-thumbnail.png";a.click();}
  async function publishVideo(e:React.FormEvent<HTMLFormElement>){e.preventDefault();if(!video){setError("पहले वीडियो फाइल चुनें।");return;}if(!channel.connected){setError("पहले अपना YouTube चैनल कनेक्ट करें।");return;}if(scheduleAt&&new Date(scheduleAt).getTime()<Date.now()+2*60_000){setError("शेड्यूल समय कम-से-कम 2 मिनट भविष्य में होना चाहिए।");return;}setUploading(true);setError("");setMessage("");setProgress(0);try{
    const sr=await fetch("/api/youtube/upload-session",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({title,description,tags:tags.split(",").map(x=>x.trim()).filter(Boolean),privacyStatus:privacy,publishAt:scheduleAt?new Date(scheduleAt).toISOString():undefined,mimeType:video.type||"video/mp4",fileSize:video.size})});
    const session=await sr.json();if(!sr.ok)throw new Error(session.error||"YouTube upload could not start.");
    await new Promise<void>((resolve,reject)=>{const xhr=new XMLHttpRequest();xhr.open("PUT",session.uploadUrl);xhr.setRequestHeader("Content-Type",video.type||"video/mp4");xhr.upload.onprogress=(ev)=>{if(ev.lengthComputable)setProgress(Math.round(ev.loaded/ev.total*100));};xhr.onload=()=>xhr.status>=200&&xhr.status<300?resolve():reject(new Error("YouTube upload failed. फिर कोशिश करें।"));xhr.onerror=()=>reject(new Error("नेटवर्क समस्या के कारण अपलोड रुक गया।"));xhr.onabort=()=>reject(new Error("अपलोड रोक दिया गया।"));xhr.send(video);});
    setMessage(scheduleAt?"वीडियो अपलोड हो गया और शेड्यूल कर दिया गया।":"वीडियो YouTube पर अपलोड और प्रकाशित हो गया।");setVideo(null);setTitle("");setDescription("");setTags("");setScheduleAt("");if(fileRef.current)fileRef.current.value="";refreshChannel();
  }catch(err){setError(err instanceof Error?err.message:"वीडियो अपलोड नहीं हो पाया।");}finally{setUploading(false);}}
  async function disconnect(){await fetch("/api/youtube/disconnect",{method:"POST"});setChannel({connected:false});setMessage("YouTube चैनल इस ब्राउज़र से डिस्कनेक्ट हो गया।");}
  return <main className="yt-app">
    <header className="yt-topbar"><Link className="yt-brand" href="/"><span className="yt-brand-icon">▶</span><span>YouTube <b>AI Studio</b></span></Link><div className="yt-top-right"><span className="yt-free-label">FREE-TIER FIRST</span><a href="https://studio.youtube.com/" target="_blank" rel="noreferrer">YouTube Studio ↗</a></div></header>
    <section className="yt-hero"><div className="yt-eyebrow">YOUR CHANNEL, ONE SMART WORKSPACE</div><h1>YouTube का काम, <span>एक ही जगह।</span></h1><p>वीडियो अपलोड करें, जानकारी तैयार करें और अभी या तय समय पर प्रकाशित करें।</p><div className="yt-hero-pills"><span>● चैनल कनेक्शन</span><span>● वीडियो अपलोड</span><span>● शेड्यूलिंग</span></div></section>
    <section className="yt-layout">
      <aside className="yt-sidebar"><div className="yt-side-title">WORKSPACE</div><a className="yt-nav-item active" href="#overview">▦ <span>डैशबोर्ड</span></a><a className="yt-nav-item" href="#upload">↑ <span>वीडियो अपलोड</span></a><a className="yt-nav-item" href="#workflow">✦ <span>AI वीडियो वर्कफ़्लो</span></a><a className="yt-nav-item" href="#settings">⚙ <span>कनेक्शन सेटिंग</span></a><div className="yt-sidebar-note"><b>आगे का रोडमैप</b><p>AI स्क्रिप्ट जनरेटर, थंबनेल मेकर और बेसिक वीडियो ट्रिमर उपलब्ध हैं।</p></div></aside>
      <div className="yt-main">
        <div className="yt-welcome-row" id="overview"><div><div className="yt-eyebrow">CHANNEL OVERVIEW</div><h2>आपका YouTube डैशबोर्ड</h2><p>पहले चैनल कनेक्ट करें, फिर वीडियो प्रकाशित करें।</p></div><button className="yt-outline-button" onClick={refreshChannel} disabled={checking}>↻ Refresh</button></div>
        <div className="yt-stats-grid"><article className="yt-stat-card"><span>CHANNEL STATUS</span><strong className={channel.connected?"yt-status-ok":""}>{checking?"जाँच जारी...":channel.connected?"Connected":"Not connected"}</strong><small>Google OAuth कनेक्शन</small></article><article className="yt-stat-card"><span>SUBSCRIBERS</span><strong>{channel.channel?.subscribers?Number(channel.channel.subscribers).toLocaleString("en-IN"):"—"}</strong><small>चैनल आँकड़े</small></article><article className="yt-stat-card"><span>TOTAL VIEWS</span><strong>{channel.channel?.views?Number(channel.channel.views).toLocaleString("en-IN"):"—"}</strong><small>चैनल आँकड़े</small></article><article className="yt-stat-card"><span>VIDEOS</span><strong>{channel.channel?.videos??"—"}</strong><small>कुल प्रकाशित वीडियो</small></article></div>
        <section className="yt-panel yt-channel-panel" id="settings"><div className="yt-panel-heading"><div><span className="yt-panel-icon">▶</span><div><h3>YouTube चैनल कनेक्शन</h3><p>Google की आधिकारिक अनुमति से सुरक्षित कनेक्शन।</p></div></div><span className={channel.connected?"yt-chip connected":"yt-chip"}>{channel.connected?"CONNECTED":"NOT CONNECTED"}</span></div>
          {channel.connected&&channel.channel?<div className="yt-connected-row">{channel.channel.thumbnail&&<img src={channel.channel.thumbnail} alt=""/>}<div><b>{channel.channel.title}</b><small>चैनल ID: {channel.channel.id}</small></div><button className="yt-outline-button" onClick={disconnect}>Disconnect</button></div>:<div className="yt-connect-cta"><p>अपना चैनल जोड़ने के बाद आप इस डैशबोर्ड से वीडियो अपलोड और शेड्यूल कर सकेंगे।</p><a className="yt-primary-button" href="/api/youtube/auth">Google से YouTube कनेक्ट करें <span>↗</span></a></div>}
        </section>
        <section className="yt-panel" id="upload"><div className="yt-panel-heading"><div><span className="yt-panel-icon">↑</span><div><h3>वीडियो अपलोड और प्रकाशित करें</h3><p>वीडियो फाइल चुनें, विवरण भरें और प्रकाशन का समय तय करें।</p></div></div><span className="yt-chip">DIRECT UPLOAD</span></div>
          <form className="yt-upload-form" onSubmit={publishVideo}><label className="yt-dropzone"><input ref={fileRef} type="file" accept="video/*,.mp4,.mov,.m4v,.webm" onChange={e=>chooseVideo(e.target.files?.[0])}/><span className="yt-upload-symbol">↑</span><b>{video?video.name:"वीडियो यहाँ चुनें"}</b><small>{video?(video.size/(1024*1024)).toFixed(1)+" MB · "+video.type:"MP4, MOV, WebM वीडियो फाइल · अपलोड सीधे YouTube पर होगा"}</small><span className="yt-choose-button">वीडियो चुनें</span></label>
            <div className="yt-form-grid"><label>वीडियो का शीर्षक<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={100} required placeholder="वीडियो का शीर्षक लिखें"/></label><label>Visibility<select value={privacy} onChange={e=>setPrivacy(e.target.value)}><option value="public">Public – सभी देख सकेंगे</option><option value="unlisted">Unlisted – लिंक से</option><option value="private">Private – केवल आप</option></select></label><label className="yt-full-field">Description<textarea value={description} onChange={e=>setDescription(e.target.value)} rows={4} maxLength={5000} placeholder="वीडियो का विवरण लिखें..."/></label><label className="yt-full-field">Tags<input value={tags} onChange={e=>setTags(e.target.value)} placeholder="news, hindi, nagpur (comma से अलग करें)"/></label><label className="yt-full-field">शेड्यूल (वैकल्पिक)<input type="datetime-local" min={new Date(Date.now()+2*60_000).toISOString().slice(0,16)} value={scheduleAt} onChange={e=>setScheduleAt(e.target.value)}/><small>शेड्यूल वीडियो तय समय तक Private रहेगा और फिर Public होगा।</small></label></div>
            {uploading&&<div className="yt-progress-wrap"><div><span>वीडियो अपलोड हो रहा है</span><b>{progress}%</b></div><div className="yt-progress"><i style={{width:progress+"%"}}/></div></div>}{message&&<div className="yt-message success">{message}</div>}{error&&<div className="yt-message error">{error}</div>}
            <div className="yt-form-footer"><small>अपलोड शुरू करने से पहले शीर्षक और Visibility जाँच लें। YouTube API quotas लागू होंगी।</small><button className="yt-primary-button" type="submit" disabled={uploading||!channel.connected}>{uploading?"अपलोड हो रहा है...":scheduleAt?"वीडियो शेड्यूल करें":"YouTube पर प्रकाशित करें"} <span>→</span></button></div>
          </form>
        </section>
        <section className="yt-panel" id="workflow"><div className="yt-panel-heading"><div><span className="yt-panel-icon">✦</span><div><h3>AI न्यूज़ स्क्रिप्ट जनरेटर</h3><p>AI से स्क्रिप्ट, YouTube शीर्षक, विवरण, टैग और थंबनेल टेक्स्ट बनवाएँ।</p></div></div><span className="yt-chip connected">GROQ AI</span></div><div className="yt-form-grid"><label className="yt-full-field">वीडियो का विषय<input value={scriptTopic} onChange={e=>setScriptTopic(e.target.value)} placeholder="जैसे: शहर में नई सड़क परियोजना"/></label><label>भाषा<select value={scriptLanguage} onChange={e=>setScriptLanguage(e.target.value)}><option>Hindi</option><option>Urdu</option><option>English</option></select></label><label>प्रस्तुति शैली<select value={scriptTone} onChange={e=>setScriptTone(e.target.value)}><option>समाचार</option><option>व्याख्यात्मक</option><option>दोस्ताना</option></select></label></div><button type="button" className="yt-primary-button" onClick={createScript} disabled={aiGenerating}>{aiGenerating?"AI स्क्रिप्ट बना रहा है…":"✦ AI से स्क्रिप्ट बनाएं →"}</button>{error&&<div className="yt-message error">{error}</div>}{message&&<div className="yt-message success">{message}</div>}<p className="yt-auto-note">AI कनेक्शन के लिए Vercel में GROQ_API_KEY जोड़ना जरूरी है। AI की बनाई खबर को तथ्य-जाँच के बाद ही प्रकाशित करें। मुफ्त API पर उपयोग की सीमा लागू होती है।</p>{scriptText&&<div className="yt-script-result"><textarea rows={13} value={scriptText} onChange={e=>setScriptText(e.target.value)}/><div className="yt-script-actions"><button type="button" className="yt-outline-button" onClick={()=>navigator.clipboard?.writeText(scriptText)}>स्क्रिप्ट कॉपी करें</button><button type="button" className="yt-outline-button" onClick={previewVoice}>आवाज़ सुनें</button><button type="button" className="yt-outline-button" onClick={stopVoice}>आवाज़ रोकें</button></div></div>}</section>
        <section className="yt-panel" id="auto-video"><div className="yt-panel-heading"><div><span className="yt-panel-icon">✦</span><div><h3>ऑटो वीडियो मेकर — मुफ्त</h3><p>AI स्क्रिप्ट, न्यूज़ स्लाइड और आपकी रिकॉर्ड की हुई आवाज़ को एक वीडियो में जोड़ें।</p></div></div><span className="yt-chip connected">BROWSER-BASED</span></div><p className="yt-auto-note">पहले अपनी स्क्रिप्ट पढ़कर आवाज़ रिकॉर्ड करें या पहले से बनी हिंदी ऑडियो फाइल चुनें। वीडियो में आवाज़ अपने आप जुड़ जाएगी। यह तरीका मुफ्त है और ऑडियो आपके ब्राउज़र में प्रोसेस होता है।</p><div className="yt-script-actions"><button type="button" className="yt-outline-button" onClick={startVoiceRecording} disabled={recordingVoice||generatingVideo}>🎙 अपनी आवाज़ रिकॉर्ड करें</button><button type="button" className="yt-outline-button" onClick={stopVoiceRecording} disabled={!recordingVoice}>रिकॉर्डिंग रोकें</button><label className="yt-choose-button">ऑडियो फाइल चुनें<input type="file" accept="audio/*" hidden onChange={event=>chooseVoiceover(event.target.files?.[0])}/></label></div>{recordingVoice&&<div className="yt-message success">रिकॉर्डिंग चालू है — स्क्रिप्ट पढ़कर बोलें।</div>}{voiceover&&<div className="yt-message success">आवाज़ तैयार: {voiceover.name} ({(voiceover.size/1024/1024).toFixed(2)} MB) <button type="button" className="yt-outline-button" onClick={()=>setVoiceover(null)}>हटाएँ</button></div>}<button type="button" className="yt-primary-button" onClick={createAutoVideo} disabled={generatingVideo||recordingVoice}>{generatingVideo?"वीडियो बनाया जा रहा है…":"✦ आवाज़ सहित वीडियो बनाएं"}</button><p className="yt-auto-note">ध्यान दें: Groq का वर्तमान TTS हिंदी आवाज़ नहीं देता। इसलिए इस मुफ्त संस्करण में अपनी आवाज़ रिकॉर्ड करें या हिंदी वॉइसओवर फाइल अपलोड करें। ब्राउज़र का “आवाज़ सुनें” बटन केवल प्रीव्यू है।</p></section>
        <section className="yt-panel"><div className="yt-panel-heading"><div><span className="yt-panel-icon">▣</span><div><h3>YouTube थंबनेल मेकर</h3><p>1280 × 720 PNG थंबनेल बनाएँ — बिना किसी paid API के।</p></div></div><span className="yt-chip connected">AVAILABLE</span></div><div className="yt-form-grid"><label className="yt-full-field">मुख्य हेडलाइन<input value={thumbHeadline} onChange={e=>setThumbHeadline(e.target.value)} maxLength={100} placeholder="आज की बड़ी खबर"/></label><label className="yt-full-field">छोटी लाइन<input value={thumbSubline} onChange={e=>setThumbSubline(e.target.value)} maxLength={55}/></label></div><canvas ref={canvasRef} width={1280} height={720} className="yt-thumb-canvas"/><button type="button" className="yt-primary-button" onClick={downloadThumbnail}>PNG थंबनेल डाउनलोड करें ↓</button></section>
        <section className="yt-panel"><div className="yt-panel-heading"><div><span className="yt-panel-icon">✂</span><div><h3>वीडियो ट्रिमर</h3><p>वीडियो का शुरुआती और अंतिम हिस्सा चुनकर नया क्लिप तैयार करें।</p></div></div><span className="yt-chip connected">BROWSER TOOL</span></div><VideoTrimmer onExport={(file)=>chooseVideo(file)} /></section>
        <div className="yt-footnote">अभी: YouTube कनेक्शन, अपलोड/शेड्यूलिंग, Groq AI स्क्रिप्ट, PNG थंबनेल और ब्राउज़र में आवाज़ रिकॉर्ड/अपलोड करके स्लाइड वीडियो में ऑडियो जोड़ना। AI तस्वीरें और बैकग्राउंड ऑटोमेशन शामिल नहीं हैं।</div>
      </div>
    </section><footer className="yt-footer">YouTube AI Studio <span>•</span> बाद में इसी सिस्टम में Facebook और Instagram जोड़े जा सकेंगे।</footer>
  </main>;
}
