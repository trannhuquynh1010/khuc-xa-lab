// The seven parts of the "Chương Từ trường" lesson. The teacher opens them one at a time.
export const magnetismParts = [
  { key: "ly9-tt-1", period: "Tiết 1 · Từ trường", title: "Từ trường của nam châm", goal: "Rắc mạt sắt, kéo la bàn để “nhìn thấy” từ trường và đường sức từ." },
  { key: "ly9-tt-2", period: "Tiết 1 · Từ trường", title: "Ống dây có dòng điện", goal: "Rắc mạt sắt quanh ống dây và so với nam châm thẳng; đoán cực bằng quy tắc nắm tay phải, làm nam châm điện mạnh hơn." },
  { key: "ly9-tt-train", period: "Tiết 1 · Từ trường", title: "Giải mã tàu điện từ", goal: "Lắp pin và nam châm cho tàu chạy trong ống dây: ống dây có dòng điện đẩy và hút nam châm." },
  { key: "ly9-tt-3", period: "Tiết 2 · Lực từ và động cơ", title: "Lực từ lên dây dẫn có dòng điện", goal: "Luyện quy tắc bàn tay trái: đoán dây bị đẩy về phía nào." },
  { key: "ly9-tt-4", period: "Tiết 2 · Lực từ và động cơ", title: "Động cơ điện một chiều", goal: "Xác định lực từ lên từng cạnh của khung dây để biết khung quay chiều nào; vai trò của cổ góp." },
  { key: "ly9-tt-5", period: "Tiết 3 · Cảm ứng điện từ", title: "Nam châm và cuộn dây", goal: "Làm 6 thí nghiệm, đếm số đường sức xuyên qua cuộn dây: khi nào có dòng điện cảm ứng, vì sao hai đèn LED sáng luân phiên?" },
  { key: "ly9-tt-6", period: "Tiết 3 · Cảm ứng điện từ", title: "Nam châm rơi trong ống nhôm", goal: "Thả nam châm trong ống nhựa và ống nhôm, giải thích bằng dòng điện xoáy." },
] as const;

export const magnetismPartKeys: string[] = magnetismParts.map((part) => part.key);

/** Only the first part is open until the teacher opens the next. */
export const defaultClosedKeys: string[] = magnetismPartKeys.slice(1);
