import { barcodeWidths } from "@/modules/inventory/barcode";

/** Renders a barcode as crisp SVG bars sized to the label. */
export function BarcodeSvg({
  value,
  className,
}: {
  value: string;
  className?: string;
}) {
  const pattern = barcodeWidths(value);
  if (!pattern) return null;
  const quiet = 10;
  const total =
    pattern.widths.reduce((sum, width) => sum + width, 0) + quiet * 2;
  let x = quiet;
  const bars: { x: number; width: number }[] = [];
  pattern.widths.forEach((width, index) => {
    if (index % 2 === 0) bars.push({ x, width });
    x += width;
  });
  return (
    <svg
      viewBox={`0 0 ${total} 40`}
      preserveAspectRatio="none"
      className={className}
      role="img"
      aria-label={value}
      shapeRendering="crispEdges"
    >
      {bars.map((bar) => (
        <rect
          key={bar.x}
          x={bar.x}
          y={0}
          width={bar.width}
          height={40}
          fill="#000"
        />
      ))}
    </svg>
  );
}
