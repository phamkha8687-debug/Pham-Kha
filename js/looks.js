/* Bộ phối sẵn. adjust: từ -100 đến 100. effects: [id, {tham số khác mặc định}]
   match (không bắt buộc): kết quả Studio.Match.stats(...) của một video mẫu, để bộ phối mang luôn màu của mẫu. */
Studio.look({ name: 'Phim nắng', adjust: { temp: 28, contrast: 12, highlights: -18, fade: 14, saturation: 6 }, effects: [['grain', { amount: .25 }], ['lightleak', { amount: .35 }]] });
Studio.look({ name: 'Đêm phố', adjust: { temp: -22, tint: 14, contrast: 24, shadows: -10, vibrance: 25 }, effects: [['glow', { amount: .55, radius: 70 }], ['vignette', { amount: .45 }]] });
Studio.look({ name: 'Hàn trong', adjust: { exposure: 14, contrast: -14, shadows: 24, temp: -6, saturation: -8, vibrance: 14 }, effects: [['soft', { amount: .28 }]] });
Studio.look({ name: 'Băng cũ', adjust: { contrast: -6, saturation: 10, fade: 18 }, effects: [['vhs', {}], ['vignette', { amount: .35 }]] });
Studio.look({ name: 'Đen trắng', adjust: { saturation: -100, contrast: 28 }, effects: [['grain', { amount: .4, color: 0 }], ['vignette', { amount: .4 }]] });
Studio.look({ name: 'Cam xanh', adjust: { contrast: 18, vibrance: 22 }, effects: [['duotone', { amount: .28, dark: '#063846', light: '#ffc48a' }]] });
Studio.look({ name: 'Mơ hồng', adjust: { tint: 22, exposure: 8, contrast: -10, fade: 12 }, effects: [['glow', { amount: .5, radius: 90, from: .35 }], ['soft', { amount: .35 }]] });
Studio.look({ name: 'Lỗi sóng', adjust: { contrast: 16, saturation: 12 }, effects: [['glitch', {}], ['crt', { curve: .15, lines: .3 }]] });
