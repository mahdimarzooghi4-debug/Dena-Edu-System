import Image from "next/image";

/** The checked-in Figma wordmark keeps its actual paths at any display density. */
export function DenaBrandLogo({ variant = "header", width, height, priority, className }: {
  variant?: "header" | "footer";
  width: number;
  height: number;
  priority?: boolean;
  className?: string;
}) {
  return <Image src={`/figma/dena-catalog/${variant}-logo.svg`} alt="دنا" width={width} height={height}
    priority={priority} className={className} style={{ objectFit: "contain" }} unoptimized />;
}
