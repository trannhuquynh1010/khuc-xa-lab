export type Cn6Lesson = { slug: string; topic: "nha-o" | "do-dung-dien" | "trang-phuc"; week: string; symbol: string; title: string; text: string; teacherTool?: boolean };

export const cn6Topics = [
  { key: "nha-o", title: "Nhà ở" },
  { key: "do-dung-dien", title: "Đồ dùng điện trong gia đình" },
  { key: "trang-phuc", title: "Trang phục" },
] as const;

/** Each lesson is a self-contained page in public/cong-nghe-6/<slug>.html. */
export const cn6Lessons: Cn6Lesson[] = [
  { slug: "khu-vuc-trong-nha", topic: "nha-o", week: "Tuần 1", symbol: "⌂", title: "Hoạt động và khu vực trong nhà", text: "Kéo mỗi hoạt động vào đúng khu vực trong nhà." },
  { slug: "vat-lieu-xay-dung", topic: "nha-o", week: "Tuần 2", symbol: "▦", title: "Phân loại vật liệu xây dựng", text: "Vật liệu có sẵn trong tự nhiên hay do con người làm ra?" },
  { slug: "cac-buoc-xay-nha", topic: "nha-o", week: "Tuần 2", symbol: "①", title: "Xếp công việc vào 3 bước xây nhà", text: "Mỗi công việc thuộc bước nào khi xây nhà?" },
  { slug: "ngoi-nha-thong-minh", topic: "nha-o", week: "Tuần 3", symbol: "◉", title: "Ngôi nhà thông minh", text: "Đổi tình huống, quan sát nhận lệnh, xử lí, chấp hành." },
  { slug: "bo-tri-ngoi-nha", topic: "nha-o", week: "Tuần 3", symbol: "▤", title: "Bố trí đồ đạc trong nhà", text: "Đổi kích thước ra số ô rồi kéo đồ đạc vào phòng." },
  { slug: "phan-loai-do-dung-dien", topic: "do-dung-dien", week: "Tuần 5", symbol: "⚡", title: "Phân loại đồ dùng điện", text: "Đồ dùng tạo ra nhiệt, chuyển động hay ánh sáng?" },
  { slug: "doc-nhan-do-dien", topic: "do-dung-dien", week: "Tuần 5", symbol: "W", title: "Đọc các con số trên nhãn", text: "Nhìn đơn vị để biết con số nói điều gì." },
  { slug: "tim-loi-an-toan-dien", topic: "do-dung-dien", week: "Tuần 6", symbol: "!", title: "Tìm 8 chỗ mất an toàn điện", text: "Bấm vào chỗ nguy hiểm rồi chọn cách làm đúng." },
  { slug: "an-toan-hay-nguy-hiem", topic: "do-dung-dien", week: "Tuần 6", symbol: "✓✗", title: "Việc làm an toàn hay nguy hiểm?", text: "Xếp mỗi việc làm khi dùng điện vào ô phù hợp." },
  { slug: "so-sanh-bong-den", topic: "do-dung-dien", week: "Tuần 7, 13", symbol: "☀", title: "So sánh bóng đèn", text: "Ba bóng cùng độ sáng, bóng nào tốn ít điện nhất?" },
  { slug: "thiet-bi-hoat-dong", topic: "do-dung-dien", week: "Tuần 7, 10–13", symbol: "→", title: "Thiết bị hoạt động thế nào?", text: "Xếp các khối đúng thứ tự rồi cấp điện để chạy thử." },
  { slug: "tiet-kiem-dien", topic: "do-dung-dien", week: "Tuần 8–12", symbol: "↓", title: "Tiết kiệm hay lãng phí điện?", text: "Việc làm nào giúp tiết kiệm điện?" },
  { slug: "dac-diem-bong-den", topic: "do-dung-dien", week: "Tuần 13", symbol: "◐", title: "Nối đặc điểm với loại bóng đèn", text: "Đặc điểm này là của loại bóng đèn nào?" },
  { slug: "noi-dung-thiet-bi", topic: "do-dung-dien", week: "Tuần 14", symbol: "⇄", title: "Nối bộ phận với đúng thiết bị", text: "Kéo mỗi bộ phận hoặc chức năng vào thiết bị của nó." },
  { slug: "trang-phuc-theo-dip", topic: "trang-phuc", week: "Tuần 16", symbol: "♢", title: "Chọn trang phục theo dịp", text: "Trang phục nào hợp với dịp nào nhất?" },
  { slug: "doan-loai-vai", topic: "trang-phuc", week: "Tuần 16", symbol: "▧", title: "Đọc nhãn, đoán loại vải", text: "Đọc thành phần trên nhãn để biết loại vải." },
  { slug: "vong-quay", topic: "nha-o", week: "Mọi tiết", symbol: "◔", title: "Vòng quay may mắn", text: "Bốc thăm đồ dùng, chọn nhóm hoặc gọi học sinh.", teacherTool: true },
];

export function getCn6Lesson(slug: string) {
  return cn6Lessons.find((lesson) => lesson.slug === slug);
}
