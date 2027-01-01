import Link from "next/link";
import NewspaperEditor from "./newspaper-editor";

export default function NewspaperEditorPage() {
  return <main className="news-editor-shell">
    <header className="news-editor-header">
      <Link href="/dashboard">← डैशबोर्ड</Link>
      <div><strong>ZARA NEWS</strong><span>NEWSPAPER DESK</span></div>
      <span className="news-free-label">FREE EDITOR</span>
    </header>
    <NewspaperEditor />
  </main>;
}
