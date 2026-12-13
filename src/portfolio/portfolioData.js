/**
 * Editable Editorial Portfolio content for BinhLN1105 (Hạ Long Bay Edition).
 * Displayed when clicking each 3D artifact atop the stone table inside the Vietnamese pavilion.
 */
export const PORTFOLIO_SECTIONS = {
  about: {
    tag: 'CUỘN THƯ · GIỚI THIỆU',
    title: 'Xin chào, mình là BinhLN1105',
    subtitle: 'Software Developer · Creative Web & Real-Time 3D Graphics',
    body: [
      'Mình xây dựng các sản phẩm web chú trọng vào kiến trúc sạch, tốc độ phản hồi tức thì và cảm giác thủ công tinh tế — kết nối tư duy kỹ thuật phần mềm với trải nghiệm thị giác giàu cảm xúc.',
      'Bối cảnh Vịnh Hạ Long bạn đang trải nghiệm được dựng 100% bằng thuật toán WebGL2 & GLSL: từ cụm núi đá vôi karst chân hàm ếch, Hòn Trống Mái mờ sương, thuyền buồm cánh dơi nâu đỏ đến mưa bão O(1) và âm thanh Web Audio không dùng bất kỳ file tài nguyên ngoài nào.',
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
    subtitle: 'Tuyển chọn các dự án kết hợp kỹ thuật hệ thống và đồ họa tương tác',
    projects: [
      {
        name: 'Vịnh Hạ Long — Interactive 3D Portfolio',
        tech: 'THREE.JS · WEBGL2 · GLSL · SDF SURFACE NETS · WEB AUDIO · VITE',
        desc: 'Không gian vịnh đá vôi 100% procedural với pipeline render 6 pass, Adaptive Quality cho Mobile/iGPU, thuyền buồm cánh dơi tương tác cá & sóng, mưa bão GPU hằng số O(1) và scrollytelling bay vào bàn đá.',
        link: 'https://github.com/BinhLN1105',
      },
      {
        name: 'WebGL & Shader Reusable Skill Suite',
        tech: 'AGENT SKILLS · GLSL · PROCEDURAL MATH · DDA RAYCASTING',
        desc: 'Bộ 6 kỹ năng kiến trúc đồ họa tái sử dụng: dựng hình procedural không cần file GLB, multi-pass rendering, shader thiên nhiên/nước 4 mùa, hoạt ảnh GPU không xương, vật lý lò xo và âm thanh Web Audio.',
        link: 'https://github.com/BinhLN1105',
      },
      {
        name: 'Hệ thống Ứng dụng Web & Mobile',
        tech: 'TYPESCRIPT · NODE.JS · ANDROID · REST API · DATABASE',
        desc: 'Các sản phẩm phần mềm thực chiến tập trung vào kiến trúc dễ bảo trì, tối ưu trải nghiệm thao tác và độ ổn định khi vận hành.',
        link: 'https://github.com/BinhLN1105',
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
      'Nếu bạn thích cách tiếp cận kỹ thuật và thẩm mỹ trong góc nhỏ Vịnh Hạ Long này, hãy kết nối trực tiếp qua GitHub hoặc Email bên dưới.',
    ],
    links: [
      { label: 'GitHub', value: 'github.com/BinhLN1105', href: 'https://github.com/BinhLN1105' },
      { label: 'Email', value: 'luubinhbeo@gmail.com', href: 'mailto:luubinhbeo@gmail.com' },
    ],
    credit: 'Cảm hứng kiến trúc đồ họa ban đầu từ Guizang (@op7418) · Tái kiến tạo bối cảnh Vịnh Hạ Long & UI bởi BinhLN1105.',
  },
};
