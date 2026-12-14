/**
 * Editable Editorial Portfolio content for BinhLN1105 (Tràng An · Ninh Bình Edition).
 * Displayed when clicking each 3D artifact atop the stone table inside the Vietnamese water pavilion.
 */
export const PORTFOLIO_SECTIONS = {
  about: {
    tag: 'CUỘN THƯ · GIỚI THIỆU',
    title: 'Xin chào, mình là BinhLN1105',
    subtitle: 'Software Developer · Creative Web & Real-Time 3D Graphics',
    body: [
      'Mình xây dựng các sản phẩm web chú trọng vào kiến trúc sạch, tốc độ phản hồi tức thì và cảm giác thủ công tinh tế — kết nối tư duy kỹ thuật phần mềm với trải nghiệm thị giác giàu cảm xúc.',
      'Bối cảnh non nước Tràng An bạn đang trải nghiệm được dựng 100% bằng thuật toán WebGL2 & GLSL: từ dãy núi đá vôi trầm tích, vòm hang luồn mờ sương, thủy đình mái ngói cổ, thuyền gỗ câu cá cùng đôi thiên nga đến mưa bão O(1) và tiếng Đàn Nguyệt Web Audio không dùng bất kỳ file tài nguyên ngoài nào.',
    ],
    highlights: [
      { label: 'Định hướng', value: 'Fullstack & Creative Frontend' },
      { label: 'Trọng tâm', value: 'Hiệu năng Web, UI/UX & WebGL' },
      { label: 'Địa điểm', value: 'Việt Nam · Remote Ready' },
    ],
  },
  projects: {
    tag: 'BÚT NGHIÊN · DỰ ÁN TIÊU BIỂU',
    title: 'Những sản phẩm tâm đắc',
    subtitle: 'Di chuột vào từng mục để mở tờ ghi chú xem trước · Lật trang để xem thêm',
    projects: [
      {
        name: 'Tràng An — Interactive 3D Portfolio',
        tech: 'THREE.JS · WEBGL2 · GLSL · SDF SURFACE NETS · WEB AUDIO',
        desc: 'Không gian non nước đá vôi Tràng An 100% procedural với pipeline render 6 pass, Adaptive Quality cho Mobile/iGPU, thuyền gỗ tương tác cá & sóng, đôi thiên nga và scrollytelling bay vào thủy đình.',
        link: 'https://github.com/BinhLN1105',
        note: {
          code: 'BẢN THẢO 01',
          year: '2026',
          role: 'Kiến trúc WebGL & Creative UI',
          diagram: 'halong',
          points: [
            '0 file model GLB / ảnh texture — dựng hoàn toàn bằng thuật toán & GLSL.',
            'Adaptive Quality + Smart GPU Pause giúp chạy mượt trên cả máy yếu & Vercel Free.',
            'Tương tác 3D trực tiếp: thuyền câu, thiên nga, núi đá vôi, bàn đá & Đàn Nguyệt.',
          ],
          caption: 'Đang chạy trực tiếp ngay trong không gian này',
        },
      },
      {
        name: 'WebGL & Shader Reusable Skill Suite',
        tech: 'AGENT SKILLS · GLSL · PROCEDURAL MATH · DDA RAYCASTING',
        desc: 'Bộ 6 kỹ năng kiến trúc đồ họa tái sử dụng: dựng hình procedural không cần file GLB, multi-pass rendering, shader thiên nhiên/nước 4 mùa và âm thanh Web Audio.',
        link: 'https://github.com/BinhLN1105',
        note: {
          code: 'BẢN THẢO 02',
          year: '2026',
          role: 'Tác giả & Hệ thống hóa Kiến thức',
          diagram: 'shader',
          points: [
            'Tách 6 module chuyên sâu: Geometry, Multi-pass, Nature Shaders, Fauna, Tactile & Audio.',
            'Chuẩn hóa công thức mưa O(1), phản chiếu gương phẳng và vật lý lò xo chạm cỏ.',
            'Tái sử dụng nhanh cho các dự án interactive web & creative showcase.',
          ],
          caption: 'Kiến trúc mô-đun hóa dễ mở rộng',
        },
      },
      {
        name: 'Hệ thống Ứng dụng Web & Mobile',
        tech: 'TYPESCRIPT · NODE.JS · ANDROID · REST API · DATABASE',
        desc: 'Các sản phẩm phần mềm thực chiến tập trung vào kiến trúc dễ bảo trì, tối ưu trải nghiệm thao tác mượt mà và độ ổn định cao khi vận hành.',
        link: 'https://github.com/BinhLN1105',
        note: {
          code: 'BẢN THẢO 03',
          year: '2025 — 2026',
          role: 'Fullstack & Mobile Developer',
          diagram: 'system',
          points: [
            'Thiết kế REST API mạch lạc, phân tầng dữ liệu rõ ràng & bảo mật phiên.',
            'Tối ưu thời gian phản hồi UI và đồng bộ trạng thái thời gian thực.',
            'Quy trình Git gọn gàng, dễ mở rộng tính năng theo từng giai đoạn.',
          ],
          caption: 'Ưu tiên độ bền vững & tốc độ phản hồi',
        },
      },
      {
        name: 'Interactive Motion & Editorial UI Lab',
        tech: 'CSS MOTION · TYPOGRAPHY · DESIGN TOKENS · ACCESSIBILITY',
        desc: 'Phòng thí nghiệm thiết kế giao diện biên tập tiếng Việt: kết hợp nhịp chuyển động vật lý tự nhiên, tương phản đọc chuẩn AAA và bố cục tối giản không rác thị giác.',
        link: 'https://github.com/BinhLN1105',
        note: {
          code: 'BẢN THẢO 04',
          year: '2026',
          role: 'UI/UX & Motion Engineering',
          diagram: 'ui',
          points: [
            'Hệ thống token màu sắc, khoảng cách và chuyển động có chủ đích.',
            'Tôn trọng prefers-reduced-motion, điều hướng bàn phím & đọc tốt trên mọi màn hình.',
            'Loại bỏ phong cách hộp kính rập khuôn, ưu tiên vật liệu giấy/gỗ/ngọc thủ công.',
          ],
          caption: 'Thủ công tinh tế trong từng điểm chạm',
        },
      },
    ],
  },
  skills: {
    tag: 'TRÀ ĐẠO · KỸ NĂNG CHUYÊN MÔN',
    title: 'Công nghệ & Chuyên môn',
    subtitle: 'Từ kiến trúc giao diện mượt mà đến đồ họa thời gian thực trên trình duyệt',
    groups: [
      {
        name: 'Frontend & Creative Graphics',
        items: ['JavaScript / TypeScript', 'Three.js & WebGL 2', 'Custom GLSL Shaders', 'Editorial UI/UX & Motion', 'Web Audio API', 'Vite'],
      },
      {
        name: 'Kiến trúc & Tối ưu hiệu năng',
        items: ['Multi-pass Rendering', 'SDF & Surface Nets', 'Voxel DDA Raycasting', 'Adaptive Quality / Smart Pause', 'Vercel Static Edge'],
      },
      {
        name: 'Backend & Kỹ thuật phần mềm',
        items: ['Node.js & REST APIs', 'Thiết kế CSDL', 'Android / Java', 'Git Workflow & Modular Refactoring'],
      },
    ],
  },
  contact: {
    tag: 'PHONG THƯ · LIÊN HỆ',
    title: 'Cùng trao đổi & hợp tác',
    subtitle: 'Sẵn sàng cho các cơ hội phát triển sản phẩm, dự án web và trải nghiệm tương tác',
    body: [
      'Nếu bạn thích cách tiếp cận kỹ thuật và thẩm mỹ trong góc nhỏ Tràng An này, hãy kết nối trực tiếp qua GitHub hoặc Email bên dưới.',
    ],
    links: [
      { label: 'GitHub', value: 'github.com/BinhLN1105', href: 'https://github.com/BinhLN1105' },
      { label: 'Email', value: 'luubinhbeo@gmail.com', href: 'mailto:luubinhbeo@gmail.com' },
    ],
    credit: 'Cảm hứng kiến trúc đồ họa ban đầu từ Guizang (@op7418) · Tái kiến tạo bối cảnh Tràng An · Ninh Bình & UI bởi BinhLN1105.',
  },
};
