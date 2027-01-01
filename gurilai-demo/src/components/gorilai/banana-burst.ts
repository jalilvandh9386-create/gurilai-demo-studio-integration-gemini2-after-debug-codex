export function playBananaBurst(button: HTMLButtonElement | null) {
  if (button?.offsetWidth && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const rect = button.getBoundingClientRect();
    for (let i = 0; i < 12; i++) {
      const banana = document.createElement("span");
      banana.textContent = "\u{1F34C}";
      banana.setAttribute("aria-hidden", "true");
      const x = (i / 11 - 0.5) * rect.width;
      Object.assign(banana.style, {
        position: "fixed", pointerEvents: "none", zIndex: "9999",
        left: rect.left + rect.width / 2 + x - 10 + "px",
        top: rect.top + (i % 2 ? rect.height : 0) - 10 + "px",
        fontSize: "20px", lineHeight: "1", opacity: "0",
      });
      document.body.append(banana);
      const drift = x * 1.6;
      const animation = banana.animate([
        { transform: "scale(.4)", opacity: 1, easing: "ease-out" },
        { transform: `translate(${drift / 2}px, -${40 + Math.random() * 65}px) rotate(120deg)`, opacity: 1, offset: .4, easing: "ease-in" },
        { transform: `translate(${drift}px, 100px) rotate(320deg)`, opacity: 0 },
      ], { duration: 850, delay: (i % 4) * 35 });
      animation.onfinish = animation.oncancel = () => banana.remove();
    }
  }
}
