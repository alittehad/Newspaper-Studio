"use client";

import { useEffect, useRef } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";

function asHtml(value: string) {
  if (/^\\s*<(p|h[1-6]|ul|ol|blockquote|div)\\b/i.test(value)) return value;
  const escaped = value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return "<p>" + escaped.replace(/\\n/g, "<br>") + "</p>";
}

type Props = {
  value: string;
  onChange: (html: string, text: string) => void;
};

export default function RichStoryEditor({ value, onChange }: Props) {
  const onChangeRef = useRef(onChange);
  useEffect(() => { onChangeRef.current = onChange; }, [onChange]);

  const editor = useEditor({
    extensions: [StarterKit],
    content: asHtml(value || "यहाँ अपनी खबर लिखें..."),
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: "tiptap-story-content",
        spellcheck: "true",
        "aria-label": "खबर लिखने का रिच टेक्स्ट एडिटर",
      },
    },
    onUpdate: ({ editor }) => onChangeRef.current(editor.getHTML(), editor.getText()),
  });

  useEffect(() => {
    if (editor && value && editor.getHTML() !== asHtml(value)) {
      editor.commands.setContent(asHtml(value), false);
    }
  }, [editor, value]);

  if (!editor) return <div className="tiptap-loading">टेक्स्ट एडिटर खुल रहा है…</div>;

  const action = (label: string, run: () => void, active = false) => (
    <button type="button" key={label} className={active ? "tiptap-tool active" : "tiptap-tool"}
      onMouseDown={(event) => event.preventDefault()} onClick={run}>{label}</button>
  );

  return (
    <div className="tiptap-story-editor">
      <div className="tiptap-toolbar" aria-label="टेक्स्ट फॉर्मेटिंग">
        {action("B", () => editor.chain().focus().toggleBold().run(), editor.isActive("bold"))}
        {action("I", () => editor.chain().focus().toggleItalic().run(), editor.isActive("italic"))}
        {action("H2", () => editor.chain().focus().toggleHeading({ level: 2 }).run(), editor.isActive("heading", { level: 2 }))}
        {action("सूची", () => editor.chain().focus().toggleBulletList().run(), editor.isActive("bulletList"))}
        {action("क्रम", () => editor.chain().focus().toggleOrderedList().run(), editor.isActive("orderedList"))}
        {action("उद्धरण", () => editor.chain().focus().toggleBlockquote().run(), editor.isActive("blockquote"))}
        {action("↶", () => editor.chain().focus().undo().run())}
        {action("↷", () => editor.chain().focus().redo().run())}
      </div>
      <EditorContent editor={editor} />
      <p className="tiptap-help">चुनकर B / I दबाएँ। हेडिंग और बुलेट सूची भी लगा सकते हैं।</p>
    </div>
  );
}
