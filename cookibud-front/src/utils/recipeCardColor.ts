const DEFAULT_CARD_COLOR = "#ffffff";

export function getRecipeCardColors(cardColor?: string): { backgroundColor: string; color: string } {
  const match = /^#([0-9a-f]{6})$/i.exec(cardColor ?? "");
  const backgroundColor = match ? `#${match[1]}` : DEFAULT_CARD_COLOR;

  if (!match) return { backgroundColor, color: "#000000" };

  const channels = [1, 3, 5].map(index => {
    const channel = Number.parseInt(match[1].slice(index, index + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];

  return {
    backgroundColor,
    color: luminance > 0.179 ? "#000000" : "#ffffff",
  };
}
