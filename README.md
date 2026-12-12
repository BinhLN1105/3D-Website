# Thủy Đình Hồ Tâm — Interactive 3D Lakeside Garden

Dự án khu vườn thủy đình giữa hồ 3D tương tác theo thời gian thực được xây dựng bằng **Vite + Three.js (r180) + WebGL2 + Web Audio API**, tổ chức theo kiến trúc module rõ ràng bởi **BinhLN1105**.

Toàn bộ hình khối 3D (đảo đá, non bộ SDF, đình lục giác, cây tùng, thảm cỏ, hoa sen, cá koi, chim hạc, bướm), hiệu ứng 4 mùa, mặt nước phản chiếu và âm thanh nền đều được sinh bằng thuật toán (100% procedural, không dùng file `.glb`, ảnh texture hay file `.mp3` bên ngoài).

---

## Cài đặt & Chạy

```bash
npm install
npm run dev      # Chạy dev server (HMR) tại http://localhost:5173
npm run build    # Build bản production ra thư mục dist/
npm run preview  # Xem trước bản build production
```

---

## Cấu trúc thư mục

```text
├── index.html                           # Trang HTML chính (tiếng Việt)
├── vite.config.js                       # Cấu hình Vite
├── .agents/skills/                      # Bộ 6 Agent Skills tái sử dụng cho các dự án 3D/WebGL sau
└── src/
    ├── main.js                          # Khởi chạy: camera orbit, 4 mùa, regrowth, vòng lặp render
    ├── styles.css                       # CSS toàn màn hình & nhãn góc phải
    ├── core/
    │   ├── math.js                      # PRNG có seed, 3D value noise, smoothstep, chuyển đổi màu hex->RGB
    │   ├── MeshBuilder.js               # Bộ dựng mesh procedural (tube, line, ball, box, beam, leaf) + SurfaceKind
    │   └── Renderer.js                  # Pipeline WebGL2 6 pass (shadow, reflection, koi pool, bokeh, MSAA, post-process)
    ├── shaders/
    │   ├── common.glsl.js               # Hàm noise & đổ bóng PCF 3x3 dùng chung
    │   ├── garden.glsl.js               # Shader địa hình, đá phân tầng, rêu mọc, gió thổi, tuyết rơi, 4 mùa
    │   ├── water.glsl.js                # Shader mặt hồ phản chiếu mây trời, đảo, gợn sóng & cá koi dưới nước
    │   ├── postprocess.glsl.js          # Hậu kỳ: SSAO, DOF xa, bloom, tia nắng, bokeh tiền cảnh, vignette, grain
    │   ├── crane.glsl.js                # Shader vỗ cánh & gập khớp vai/khuỷu/cổ tay của chim hạc
    │   └── koi.glsl.js                  # Shader uốn thân sóng chạy & vảy/hoa văn cá koi
    ├── geometry/
    │   ├── terrain.js                   # Địa hình đảo, hòn non bộ (SDF + Surface Nets), tảng đá & bậc thang
    │   ├── pavilion.js                  # Đình lục giác mái cong, cột son, lan can, ngói & chuông gió
    │   ├── trees.js                     # Cây tùng cổ thụ bên đình, 6 cây phụ & 43 bụi cây
    │   └── flora.js                     # 26.600 cụm cỏ, hoa dại, dương xỉ, dây leo rủ, lá sen & hoa sen
    ├── fauna/
    │   ├── cranes.js                    # 3 chim hạc bay lượn theo quỹ đạo
    │   ├── koi.js                       # 6 cá koi bơi tránh nhau, tránh bờ & phản ứng khi click/di chuột
    │   ├── butterflies.js               # 4 con bướm đậu trên hoa & cánh hoa/lá rơi theo gió
    │   └── fishingBoat.js               # Thuyền gỗ, ông lão câu cá, đèn lồng mũi thuyền, cần/dây/phao tương tác cá koi & 4 mùa
    ├── environment/
    │   ├── foregroundFoliage.js         # Tán lá tiền cảnh làm mờ bokeh ở hai góc dưới
    │   ├── particles.js                 # 1.070 hạt không khí (đom đóm mùa hạ, lá rơi mùa thu, tuyết mùa đông)
    │   └── rain.js                      # 2.400 vệt mưa 100% GPU (1 draw call, tự nghiêng theo gió & chuyển bão tuyết mùa đông)
    ├── interaction/
    │   ├── brushPhysics.js              # Voxel spatial hash grid, raycast DDA & mô phỏng lò xo uốn cong cây cỏ
    │   └── gardenInteraction.js         # Click trồng sen trên nước, mọc rêu/dương xỉ trên đá, trồng hoa trên cỏ
    └── audio/
        └── AmbientAudio.js              # Tổng hợp âm thanh Web Audio (gió, reverb, đàn ngũ cung, tiếng chim)
```

---

## Bộ Skills tái sử dụng (`.agents/skills/`)

Toàn bộ kỹ thuật đồ họa, shader, chuyển động, tương tác và âm thanh trong dự án đã được đóng gói thành 6 skill độc lập để tái sử dụng cho các dự án WebGL/Three.js về sau:

1. `webgl-procedural-geometry` — Dựng hình 3D procedural bằng `MeshBuilder`, SDF + Surface Nets, địa hình heightfield, kiến trúc & cây cối không cần `.glb`.
2. `webgl-multipass-rendering` — Pipeline render WebGL2 đa pass (shadow map, mirror reflection, pool, bokeh, MSAA) & hậu kỳ (SSAO, DOF, bloom, light shaft, film grain).
3. `glsl-nature-water-shaders` — Shader thiên nhiên, vật liệu không texture (đá phân tầng, rêu, vỏ cây), hệ thống 4 mùa, hạt thời tiết & mặt nước phản chiếu.
4. `webgl-organic-motion-fauna` — Hoạt ảnh GPU không dùng xương (cá uốn thân, chim vỗ cánh 3 khớp, gió & mọc cây) kết hợp AI sinh vật nhẹ (boids, né va chạm, bướm).
5. `webgl-tactile-interaction` — Voxel hash grid + DDA raycasting, uốn cong thảm thực vật theo vật lý lò xo (`Int16Array` dynamic buffer), trồng cây tương tác & camera UX.
6. `webaudio-procedural-soundscape` — Tổng hợp âm thanh nền Web Audio API không file âm thanh (gió LFO, convolution reverb, đàn ngũ cung, tiếng chim).

---

## Tương tác & Phím tắt

### Chuột / Cảm ứng
* **Kéo chuột / 1 ngón tay:** Xoay camera quanh hòn đảo.
* **Cuộn chuột / Chụm 2 ngón:** Phóng to / thu nhỏ.
* **Di chuột qua cỏ, hoa, lá sen, nước:** Làm cong cây cỏ theo vật lý lò xo, rung lá rơi, làm bướm bay lên, tạo gợn sóng và khuấy động đàn cá koi.
* **Click mặt nước:** Tạo sóng tròn, gọi cá koi bơi lại và mọc thêm lá sen + hoa sen.
* **Click vào tảng đá:** Mọc rêu lan dần trên đá kèm cụm dương xỉ.
* **Click vào thảm cỏ / bụi cây:** Mọc thêm hoa dại và cỏ mới.
* **Click vào ngôi đình:** Phóng cận và tự xoay chậm quanh đình (click lần nữa để quay về góc nhìn mặc định).
* **Click vào cây tùng cổ thụ:** Chuyển đổi giữa **4 mùa** (Xuân → Hạ → Thu → Đông).
* **Nhấn giữ (>1.4 giây) vào cây tùng cổ thụ:** Chạy lại hiệu ứng toàn bộ vườn thu gọn rồi mọc lại từ đầu.

### Bàn phím
* `1` `2` `3` `4`: Chọn nhanh mùa Xuân / Hạ / Thu / Đông
* `w`: Chuyển thời tiết (**Quang đãng** → **Mưa rào** → **Mưa bão · Gió mạnh**; mùa Đông tự chuyển sang tuyết dày / bão tuyết)
* `r`: Đặt lại góc nhìn camera mặc định
* `g`: Chạy hiệu ứng vườn mọc lại (regrowth)
* `m`: Bật / tắt âm thanh nền Web Audio
* `f`: Toàn màn hình
* `←` `→` `↑` `↓`, `+`/`=`, `-`: Xoay và zoom camera

---

## Vinh danh tác giả gốc

Dự án này được tách cấu trúc, Việt hóa và tổng hợp thành bộ skills học tập dựa trên tác phẩm WebGL 3D gốc tuyệt đẹp của **Guizang (`@op7418`)**:
* Trang gốc: https://guizang-isle.op7418.chatgpt.site
* Tác giả gốc: https://x.com/op7418
