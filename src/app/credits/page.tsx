import { readFileSync } from "node:fs";
import { join } from "node:path";
import Link from "next/link";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "เครดิตรูปภาพ · ระบบสต็อก" };

type Credit = { file: string; title: string; author: string; source: string; licence: string };

// Parse markdown links "[text](url)" in a table cell.
const link = (cell: string) => {
  const m = cell.match(/\[([^\]]+)\]\(([^)]+)\)/);
  return m ? { text: m[1], href: m[2] } : { text: cell, href: "" };
};

function loadCredits(): Credit[] {
  const md = readFileSync(join(process.cwd(), "public/images/CREDITS.md"), "utf8");
  return md
    .split("\n")
    .filter((line) => line.startsWith("| `images/"))
    .map((line) => {
      const [file, title, author, source, licence] = line
        .split("|")
        .slice(1, 6)
        .map((c) => c.trim());
      return { file: file.replace(/`/g, ""), title, author, source, licence };
    });
}

/** Public attribution page required by the CC BY / CC BY-SA photos (linked from sign-in and the sidebar). */
export default function CreditsPage() {
  const credits = loadCredits();
  return (
    <main className="mx-auto max-w-5xl px-4 py-12 md:px-8">
      <PageHeader
        eyebrow="ระบบสต็อก"
        title="เครดิตรูปภาพ"
        description="รูปทั้งหมดมาจาก Wikimedia Commons ภายใต้สัญญาอนุญาตที่อนุญาตให้ใช้เชิงพาณิชย์ ทุกไฟล์ถูกครอป ย่อขนาด และแปลงเป็น WebP สำหรับแอปนี้"
        actions={
          <Link href="/" className="text-table font-medium text-primary underline underline-offset-4">
            กลับหน้าหลัก
          </Link>
        }
      />
      <div className="ui-card overflow-x-auto p-0">
        <table className="w-full text-table">
          <thead>
            <tr>
              <th className="px-4 py-3 text-left">ไฟล์</th>
              <th className="px-4 py-3 text-left">ผลงาน</th>
              <th className="px-4 py-3 text-left">ผู้สร้าง</th>
              <th className="px-4 py-3 text-left">สัญญาอนุญาต</th>
            </tr>
          </thead>
          <tbody>
            {credits.map((c) => {
              const source = link(c.source);
              const licence = link(c.licence);
              return (
                <tr key={c.file}>
                  <td className="border-b px-4 py-2.5 font-mono text-[12px] text-ink-muted">{c.file}</td>
                  <td className="border-b px-4 py-2.5">
                    {source.href ? (
                      <a
                        href={source.href}
                        className="text-primary underline underline-offset-4"
                        rel="noreferrer"
                        target="_blank"
                      >
                        {c.title}
                      </a>
                    ) : (
                      c.title
                    )}
                  </td>
                  <td className="border-b px-4 py-2.5">{c.author}</td>
                  <td className="border-b px-4 py-2.5">
                    {licence.href ? (
                      <a
                        href={licence.href}
                        className="text-primary underline underline-offset-4"
                        rel="noreferrer"
                        target="_blank"
                      >
                        {licence.text}
                      </a>
                    ) : (
                      licence.text
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </main>
  );
}
