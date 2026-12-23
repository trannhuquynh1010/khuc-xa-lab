// The six parts of the "Từ trường trực quan" lesson. The teacher opens them one at a time.
export const magnetismParts = [
  { key: "ly9-tt-1", period: "Tiết 1 · Từ trường", title: "Từ trường của nam châm", goal: "Rắc mạt sắt, kéo la bàn để “nhìn thấy” từ trường và đường sức từ." },
  { key: "ly9-tt-2", period: "Tiết 1 · Từ trường", title: "Ống dây có dòng điện thành nam châm", goal: "Đoán cực của ống dây bằng quy tắc nắm tay phải, làm nam châm điện mạnh hơn." },
  { key: "ly9-tt-3", period: "Tiết 2 · Lực từ và động cơ", title: "Lực từ lên dây dẫn có dòng điện", goal: "Luyện quy tắc bàn tay trái: đoán dây bị đẩy về phía nào." },
  { key: "ly9-tt-4", period: "Tiết 2 · Lực từ và động cơ", title: "Vì sao động cơ quay mãi?", goal: "So sánh khung dây không có cổ góp, có cổ góp và động cơ cạo nửa trục của em." },
  { key: "ly9-tt-5", period: "Tiết 3 · Cảm ứng điện từ", title: "Nam châm và cuộn dây", goal: "Đưa nam châm vào – ra, quay nam châm: khi nào có dòng điện cảm ứng?" },
  { key: "ly9-tt-6", period: "Tiết 3 · Cảm ứng điện từ", title: "Nam châm rơi trong ống nhôm", goal: "Thả nam châm trong ống nhựa và ống nhôm, giải thích bằng dòng điện xoáy." },
] as const;

export const magnetismPartKeys: string[] = magnetismParts.map((part) => part.key);

/** Only the first part is open until the teacher opens the next. */
export const defaultClosedKeys: string[] = magnetismPartKeys.slice(1);
