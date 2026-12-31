"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged, signInWithPopup, GoogleAuthProvider, signOut, type User } from "firebase/auth";
import { collection, addDoc, onSnapshot, orderBy, query, serverTimestamp, doc, updateDoc, deleteDoc } from "firebase/firestore";
import { firebaseAuth, firestoreDb } from "@/utils/firebase/client";
import NewspaperEditor from "@/components/newspaper-editor";

type NewspaperProject = {
  id: string;
  name: string;
  newspaperName: string;
  language: string;
  pageSize: string;
};

const languages = ["हिंदी", "English", "मराठी", "ગુજરાતી"];
const pageSizes = ["Broadsheet", "Berliner", "Tabloid", "A4"];

export default function Home() {
  const [language, setLanguage] = useState("हिंदी");
  const [user, setUser] = useState<User | null>(null);
  const [projects, setProjects] = useState<NewspaperProject[]>([]);
  const [activeProject, setActiveProject] = useState<NewspaperProject | null>(null);
  const [projectName, setProjectName] = useState("");
  const [newspaperName, setNewspaperName] = useState("");
  const [pageSize, setPageSize] = useState("Broadsheet");
  const [fileName, setFileName] = useState("");
  const [pdfUrl, setPdfUrl] = useState("");
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => onAuthStateChanged(firebaseAuth, setUser), []);

  useEffect(() => {
    if (!user) {
      setProjects([]);
      setActiveProject(null);
      return;
    }
    const projectsQuery = query(collection(firestoreDb, "users", user.uid, "projects"), orderBy("updatedAt", "desc"));
    return onSnapshot(projectsQuery, (snapshot) => {
      const next = snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as NewspaperProject));
      setProjects(next);
      setActiveProject((current) => current ? next.find((item) => item.id === current.id) ?? null : null);
    }, (snapshotError) => setError(snapshotError.message));
  }, [user]);

  async function handleGoogleSignIn() {
    setBusy(true); setError(""); setMessage("");
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      await signInWithPopup(firebaseAuth, provider);
      setMessage("Google से लॉगिन सफल रहा।");
    } catch (e) { setError(e instanceof Error ? e.message : "Google लॉगिन पूरा नहीं हो पाया।"); }
    finally { setBusy(false); }
  }

  async function createProject(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !projectName.trim()) return;
    setBusy(true); setError("");
    try {
      const created = await addDoc(collection(firestoreDb, "users", user.uid, "projects"), {
        name: projectName.trim(),
        newspaperName: newspaperName.trim() || projectName.trim(),
        language,
        pageSize,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setProjectName(""); setNewspaperName("");
      setMessage("आपका अलग अखबार प्रोजेक्ट बन गया है।");
      setActiveProject({ id: created.id, name: projectName.trim(), newspaperName: newspaperName.trim() || projectName.trim(), language, pageSize });
    } catch (e) { setError(e instanceof Error ? e.message : "प्रोजेक्ट नहीं बन पाया। Firebase Firestore सेटिंग जाँचें।"); }
    finally { setBusy(false); }
  }

  async function saveProjectSettings() {
    if (!user || !activeProject) return;
    try {
      await updateDoc(doc(firestoreDb, "users", user.uid, "projects", activeProject.id), {
        language, pageSize, updatedAt: serverTimestamp(),
      });
      setMessage("प्रोजेक्ट की सेटिंग सेव हो गई।");
    } catch (e) { setError(e instanceof Error ? e.message : "सेटिंग सेव नहीं हुई।"); }
  }

  async function removeProject(project: NewspaperProject) {
    if (!user || !window.confirm(`“${project.name}” प्रोजेक्ट हटाएँ?`)) return;
    try {
      await deleteDoc(doc(firestoreDb, "users", user.uid, "projects", project.id));
      if (activeProject?.id === project.id) { setActiveProject(null); clearPdf(); }
      setMessage("प्रोजेक्ट हटा दिया गया।");
    } catch (e) { setError(e instanceof Error ? e.message : "प्रोजेक्ट नहीं हट पाया।"); }
  }

  function clearPdf() {
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    setFileName(""); setPdfFile(null); setPdfUrl(""); setEditorOpen(false);
  }

  function handleFile(file?: File) {
    if (!file) return;
    if (file.type !== "application/pdf") { setError("कृपया PDF फाइल चुनें।"); return; }
    clearPdf();
    setFileName(file.name); setPdfFile(file); setPdfUrl(URL.createObjectURL(file));
    setError("");
  }

  async function handleSignOut() {
    await signOut(firebaseAuth);
    clearPdf(); setMessage("आप लॉगआउट हो गए हैं।"); setError("");
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#"><span className="brand-mark">N</span><span>Newspaper <b>Studio</b></span></a>
        <div className="top-actions">
          <span className="status"><i /> हर अकाउंट का अलग प्रोजेक्ट</span>
          {user ? <div className="account-actions"><span className="account-email">{user.email}</span><button className="login-button" type="button" onClick={handleSignOut}>लॉगआउट</button></div> :
            <button className="login-button" type="button" onClick={handleGoogleSignIn} disabled={busy}>{busy ? "कृपया प्रतीक्षा करें..." : "Google से लॉगिन"}</button>}
        </div>
      </header>

      <section className="hero">
        <div className="eyebrow">YOUR NEWSROOM, YOUR DESIGN</div>
        <h1>अपना अखबार <span>बनाएँ।</span></h1>
        <p>हर अखबार का अलग प्रोजेक्ट, अलग सेटिंग और निजी कार्यक्षेत्र।</p>
        <div className="language-row" aria-label="भाषा चुनें">
          {languages.map((item) => <button key={item} className={language === item ? "language active" : "language"} onClick={() => setLanguage(item)}>{item}</button>)}
        </div>
      </section>

      {!user ? <section className="workspace"><h2>अपना निजी न्यूज़रूम खोलें</h2><p>अपने Google अकाउंट से लॉगिन करें। आपके प्रोजेक्ट उसी अकाउंट के अंदर रहेंगे।</p><button className="login-button" onClick={handleGoogleSignIn} disabled={busy}>Google से लॉगिन करें</button></section> :
      <section className="workspace">
        <div className="section-heading"><div><span className="step">01</span><div><h2>आपके अखबार प्रोजेक्ट</h2><p>हर प्रोजेक्ट आपके Google अकाउंट के अंदर अलग सेव होगा।</p></div></div><span className="file-tag">MY NEWSROOM</span></div>

        <form className="project-form" onSubmit={createProject}>
          <h3>नया अखबार प्रोजेक्ट बनाएँ</h3>
          <div className="project-fields">
            <label>प्रोजेक्ट का नाम<input value={projectName} onChange={(e) => setProjectName(e.target.value)} placeholder="जैसे: मेरा दैनिक अखबार" required maxLength={80} /></label>
            <label>अखबार का नाम<input value={newspaperName} onChange={(e) => setNewspaperName(e.target.value)} placeholder="अखबार पर छपने वाला नाम" maxLength={80} /></label>
            <label>पेज का आकार<select value={pageSize} onChange={(e) => setPageSize(e.target.value)}>{pageSizes.map((size) => <option key={size}>{size}</option>)}</select></label>
            <button className="auth-submit" type="submit" disabled={busy || !projectName.trim()}>+ नया प्रोजेक्ट बनाएँ</button>
          </div>
        </form>

        <div className="project-list">
          {projects.length === 0 ? <p className="empty-projects">अभी कोई प्रोजेक्ट नहीं है। ऊपर नाम लिखकर पहला अखबार बनाएँ।</p> :
            projects.map((project) => <article className={activeProject?.id === project.id ? "project-card selected" : "project-card"} key={project.id}>
              <button className="project-open" type="button" onClick={() => { setActiveProject(project); setLanguage(project.language || "हिंदी"); setPageSize(project.pageSize || "Broadsheet"); clearPdf(); }}>
                <strong>{project.newspaperName || project.name}</strong><span>{project.name} · {project.pageSize || "Broadsheet"} · {project.language || "हिंदी"}</span>
              </button>
              <button className="project-delete" type="button" onClick={() => removeProject(project)} aria-label="प्रोजेक्ट हटाएँ">हटाएँ</button>
            </article>)}
        </div>

        {activeProject && <div className="project-workspace">
          <div className="section-heading"><div><span className="step">02</span><div><h2>{activeProject.newspaperName}</h2><p>यह आपका निजी प्रोजेक्ट है।</p></div></div><span className="file-tag">SELECTED PROJECT</span></div>
          <div className="project-fields settings-fields">
            <label>अखबार की भाषा<select value={language} onChange={(e) => setLanguage(e.target.value)}>{languages.map((item) => <option key={item}>{item}</option>)}</select></label>
            <label>पेज का आकार<select value={pageSize} onChange={(e) => setPageSize(e.target.value)}>{pageSizes.map((size) => <option key={size}>{size}</option>)}</select></label>
            <button className="auth-submit" type="button" onClick={saveProjectSettings}>सेटिंग सेव करें</button>
          </div>
          <label className="upload-panel" htmlFor="pdf-upload"><span className="upload-icon">↑</span><strong>इस प्रोजेक्ट की PDF चुनें</strong><span>पुराने अखबार की PDF खोलकर उसका प्रीव्यू देखें</span><small>केवल PDF फाइल · अभी ब्राउज़र में अस्थायी</small><input id="pdf-upload" type="file" accept="application/pdf,.pdf" onChange={(e) => handleFile(e.target.files?.[0])} /></label>
          {fileName && <div className="file-info"><div><span className="pdf-icon">PDF</span><div><strong>{fileName}</strong><small>यह PDF अभी ऑनलाइन सेव नहीं हुई है।</small></div></div><button onClick={clearPdf} type="button">हटाएँ</button></div>}
          {pdfUrl && <div className="preview"><div className="preview-heading"><strong>आपकी PDF तैयार है</strong><a href={pdfUrl} target="_blank" rel="noreferrer">मूल PDF खोलें ↗</a></div><div className="editor-launch"><p>अब इस PDF के पेज पर नए टेक्स्ट और फोटो जोड़ें, उन्हें खिसकाएँ और एडिटेड PDF डाउनलोड करें।</p><button className="auth-submit" type="button" onClick={() => setEditorOpen(true)}>अखबार एडिटर खोलें</button></div></div>}
          {editorOpen && pdfFile && <NewspaperEditor file={pdfFile} onClose={() => setEditorOpen(false)} />}
          <p className="coming-note">प्रोजेक्ट का नाम और सेटिंग ऑनलाइन सेव होते हैं। PDF और एडिट अभी आपके ब्राउज़र में रहते हैं; ऑनलाइन PDF स्टोरेज अभी चालू नहीं है।</p>
        </div>}
      </section>}
      {message && <p className="notice success-notice workspace" role="status">{message}</p>}
      {error && <p className="notice error-notice workspace" role="alert">{error}</p>}
      <footer>Newspaper Studio <span>•</span> आपका अखबार, आपकी पहचान</footer>
    </main>
  );
}
