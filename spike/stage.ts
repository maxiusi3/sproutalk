// 录屏测试用的动画：僵尸从右往左走向水晶，上方显示当前歌句。

export function startStage(canvas: HTMLCanvasElement, caption: () => string): void {
  const g = canvas.getContext('2d');
  if (!g) return;
  const t0 = performance.now();

  const frame = (now: number) => {
    const t = (now - t0) / 1000;
    const { width: w, height: h } = canvas;
    const ground = h * 0.78;

    g.fillStyle = '#2b1748';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#35602b';
    g.fillRect(0, ground, w, h - ground);

    // 水晶
    g.fillStyle = '#7fe0ff';
    g.beginPath();
    g.moveTo(60, ground - 90);
    g.lineTo(90, ground - 45);
    g.lineTo(60, ground);
    g.lineTo(30, ground - 45);
    g.closePath();
    g.fill();

    // 僵尸
    for (let i = 0; i < 3; i++) {
      const span = w - 140;
      const x = w - 30 - ((t * 50 + i * (span / 3)) % span);
      const y = ground - 34 + Math.sin(t * 6 + i) * 4;
      g.fillStyle = '#8fd16a';
      g.beginPath();
      g.arc(x, y, 26, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#1b1b1b';
      g.beginPath();
      g.arc(x - 9, y - 6, 4, 0, Math.PI * 2);
      g.arc(x + 9, y - 6, 4, 0, Math.PI * 2);
      g.fill();
    }

    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.font = 'bold 26px system-ui, sans-serif';
    g.fillText(caption(), w / 2, 52, w - 40);
    g.textAlign = 'right';
    g.font = '16px system-ui, sans-serif';
    g.fillText(`${t.toFixed(1)}s`, w - 14, h - 14);

    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
