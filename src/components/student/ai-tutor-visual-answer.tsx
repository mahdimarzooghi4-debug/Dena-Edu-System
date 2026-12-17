import Link from "next/link";
import { useId } from "react";
import type { TutorVisualAnswer } from "./ai-tutor-visual-contract";

const format = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 2 });

export function AiTutorVisualAnswer({ value, courseId }: { value: TutorVisualAnswer; courseId: string }) {
  const titleId = useId();
  const descriptionId = useId();
  const { diagram, source } = value;
  const isTriangle = diagram.kind === "triangle_altitude";

  return (
    <figure dir="rtl" className="space-y-3">
      <svg viewBox={isTriangle ? "0 0 100 100" : "0 0 180 100"} role="img"
        aria-labelledby={titleId} aria-describedby={descriptionId}
        className="mx-auto block h-auto w-full max-w-[24rem] rounded-xl border border-dena-line bg-white">
        <title id={titleId}>{isTriangle ? "ارتفاع مثلث" : "نمودار میله‌ای درصدها"}</title>
        {diagram.kind === "triangle_altitude" ? (
          <>
            <desc id={descriptionId}>خط نارنجی از رأس تا قاعده عمود است. مربع کوچک زاویهٔ راست را نشان می‌دهد.</desc>
            <polygon points={`${diagram.left.x},${diagram.left.y} ${diagram.apex.x},${diagram.apex.y} ${diagram.right.x},${diagram.right.y}`}
              fill="#f3edff" stroke="#38256c" strokeWidth="1.5" />
            <line x1={diagram.apex.x} y1={diagram.apex.y} x2={diagram.apex.x} y2={diagram.left.y}
              stroke="#b53f18" strokeWidth="2" strokeDasharray="3 2" />
            <path d={`M${diagram.apex.x} ${diagram.left.y - 5} h5 v5`}
              fill="none" stroke="#b53f18" strokeWidth="1.2" />
            <text style={{ direction: "rtl" }} x={diagram.apex.x} y={diagram.apex.y - 5} textAnchor="middle" fill="#38256c" fontSize="5">رأس</text>
            <text style={{ direction: "rtl" }} x={(diagram.left.x + diagram.right.x) / 2} y={diagram.left.y + 10}
              textAnchor="middle" fill="#38256c" fontSize="5">قاعده</text>
          </>
        ) : (
          <>
            <desc id={descriptionId}>{diagram.bars.map(({ label, percent }) =>
              `${label}: ${format.format(percent)} درصد`,
            ).join("، ")}</desc>
            <line x1="13" y1="80" x2="165" y2="80" stroke="#38256c" strokeWidth="1" />
            {diagram.bars.map(({ label, percent }, index) => {
              const x = 164 - (index + 0.5) * 148 / diagram.bars.length;
              const height = percent * 0.56;
              return <g key={label}>
                <rect x={x - 11} y={80 - height} width="22" height={height} rx="2" fill="#6848aa" />
                <text x={x} y={75 - height} textAnchor="middle" fill="#38256c" fontSize="6">{format.format(percent)}٪</text>
                <text style={{ direction: "rtl" }} x={x} y="91" textAnchor="middle" fill="#38256c" fontSize="5">{label}</text>
              </g>;
            })}
          </>
        )}
      </svg>
      <figcaption className="text-sm leading-7 text-dena-muted">
        بازترسیم آموزشی بر اساس بخش بازبینی‌شدهٔ ویدئو: {source.title} · ثانیهٔ {format.format(source.timestampSeconds)}
      </figcaption>
      <Link href={`/student/courses/${courseId}/watch#video-${source.assetId}`}
        className="inline-block text-sm font-bold text-dena-brand underline underline-offset-4">
        رفتن به ویدئوی منبع
      </Link>
    </figure>
  );
}
