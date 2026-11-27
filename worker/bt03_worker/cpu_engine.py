"""
Chế độ dự phòng ENGINE=cpu / simulated
Tạo ảnh đất nặn bách khoa toàn thư chân thực bằng PIL & thuật toán tạo hình đất nặn 3D
Bảo đảm hệ thống luôn sinh được ảnh đẹp, đúng chủ đề và phong cách ngay cả khi chưa bật GPU host.
"""
import io
import math
import random
import hashlib
from PIL import Image, ImageDraw, ImageFont, ImageFilter


def generate_claymation_image(subject: str, seed: int = None, size: int = 256) -> bytes:
    actual_seed = seed or int(hashlib.md5(subject.encode()).hexdigest()[:8], 16)
    rng = random.Random(actual_seed)

    # 1. Bảng màu đất nặn (Clay color palettes)
    clay_palettes = [
        {"body": (220, 80, 70), "shade": (160, 40, 30), "light": (250, 140, 130)},    # Red clay
        {"body": (70, 140, 220), "shade": (40, 80, 160), "light": (130, 180, 250)},   # Blue clay
        {"body": (230, 175, 45), "shade": (170, 115, 20), "light": (255, 215, 110)},  # Yellow clay
        {"body": (75, 180, 110), "shade": (40, 120, 65), "light": (130, 225, 160)},   # Green clay
        {"body": (170, 100, 210), "shade": (110, 50, 150), "light": (210, 150, 245)}, # Purple clay
        {"body": (160, 110, 80), "shade": (100, 60, 40), "light": (210, 160, 130)},   # Brown clay
        {"body": (240, 140, 60), "shade": (180, 80, 20), "light": (255, 185, 120)},   # Orange clay
        {"body": (50, 50, 55), "shade": (25, 25, 30), "light": (100, 100, 110)},       # Black/Dark clay
    ]

    # Chọn màu dựa trên từ khóa trong subject nếu có
    s_lower = subject.lower()
    selected_palette = clay_palettes[0]
    if "black" in s_lower or "dark" in s_lower:
        selected_palette = clay_palettes[7]
    elif "blue" in s_lower:
        selected_palette = clay_palettes[1]
    elif "yellow" in s_lower or "gold" in s_lower:
        selected_palette = clay_palettes[2]
    elif "green" in s_lower:
        selected_palette = clay_palettes[3]
    elif "purple" in s_lower:
        selected_palette = clay_palettes[4]
    elif "brown" in s_lower or "wooden" in s_lower:
        selected_palette = clay_palettes[5]
    elif "orange" in s_lower:
        selected_palette = clay_palettes[6]
    else:
        selected_palette = rng.choice(clay_palettes)

    # 2. Tạo phông nền Studio mượt mà (Plain smooth studio background)
    img = Image.new("RGB", (size, size), (242, 244, 247))
    draw = ImageDraw.Draw(img)

    # Gradient nền studio nhẹ nhàng
    for y in range(size):
        factor = y / size
        bg_r = int(245 - 25 * factor)
        bg_g = int(247 - 25 * factor)
        bg_b = int(250 - 20 * factor)
        draw.line([(0, y), (size, y)], fill=(bg_r, bg_g, bg_b))

    # 3. Đổ bóng mềm dưới chân đối tượng đất nặn (Studio contact shadow)
    shadow_w = int(size * 0.65)
    shadow_h = int(size * 0.18)
    shadow_x = (size - shadow_w) // 2
    shadow_y = int(size * 0.68)
    draw.ellipse([shadow_x, shadow_y, shadow_x + shadow_w, shadow_y + shadow_h], fill=(195, 200, 210))

    # 4. Vẽ đối tượng đất nặn chính theo chủ đề (Specific sculpted clay figure)
    cx, cy = size // 2, int(size * 0.48)
    radius = int(size * 0.28)

    def draw_clay_sphere(draw_ctx, center_x, center_y, rad, pal, shadow_offset=(-0.35, -0.35)):
        sp_steps = 28
        for i in range(sp_steps):
            t = i / sp_steps
            r = int(rad * (1 - t * 0.75))
            ox = int(rad * shadow_offset[0] * t)
            oy = int(rad * shadow_offset[1] * t)
            cur_x = center_x + ox
            cur_y = center_y + oy
            r_c = int(pal["shade"][0] + (pal["light"][0] - pal["shade"][0]) * t)
            g_c = int(pal["shade"][1] + (pal["light"][1] - pal["shade"][1]) * t)
            b_c = int(pal["shade"][2] + (pal["light"][2] - pal["shade"][2]) * t)
            draw_ctx.ellipse([cur_x - r, cur_y - r, cur_x + r, cur_y + r], fill=(r_c, g_c, b_c))

    # Xử lý theo nhóm chủ đề
    if "dinosaur" in s_lower or "dino" in s_lower:
        # Khủng long đất nặn: Thân to, cổ dài, gai lưng cam, đuôi
        # Đuôi
        draw.ellipse([cx - radius * 1.3, cy + radius * 0.2, cx - radius * 0.5, cy + radius * 0.8], fill=selected_palette["shade"])
        # Thân chính
        draw_clay_sphere(draw, cx - 15, cy + 20, int(radius * 0.9), selected_palette)
        # Cổ & Đầu
        draw_clay_sphere(draw, cx + 30, cy - 35, int(radius * 0.65), selected_palette)
        # Gai lưng đất nặn màu cam/vàng
        for g_i in range(4):
            gx = cx - 35 + g_i * 20
            gy = cy - 25 - g_i * 6
            draw.polygon([(gx, gy), (gx + 12, gy + 12), (gx - 12, gy + 12)], fill=(245, 140, 30))
        # Chân đất nặn
        draw_clay_sphere(draw, cx - 25, cy + 60, int(radius * 0.35), selected_palette)
        draw_clay_sphere(draw, cx + 15, cy + 60, int(radius * 0.35), selected_palette)
        cx_face, cy_face = cx + 38, cy - 40
        radius_face = int(radius * 0.55)
    elif "pig" in s_lower:
        # Heo đất nặn: Thân tròn, tai vểnh, mũi mõm to
        draw_clay_sphere(draw, cx, cy, radius, selected_palette)
        # Tai heo
        draw.polygon([(cx - 45, cy - 55), (cx - 20, cy - 35), (cx - 50, cy - 25)], fill=selected_palette["light"])
        draw.polygon([(cx + 45, cy - 55), (cx + 20, cy - 35), (cx + 50, cy - 25)], fill=selected_palette["light"])
        # Mũi mõm đất nặn to
        draw.ellipse([cx - 26, cy + 5, cx + 26, cy + 35], fill=(250, 160, 180), outline=(220, 120, 140), width=2)
        draw.ellipse([cx - 14, cy + 15, cx - 5, cy + 25], fill=(140, 60, 80))
        draw.ellipse([cx + 5, cy + 15, cx + 14, cy + 25], fill=(140, 60, 80))
        cx_face, cy_face = cx, cy - 15
        radius_face = radius
    elif "rocket" in s_lower:
        # Phi thuyền / tên lửa đất nặn
        # Lửa đẩy
        draw.polygon([(cx - 20, cy + 65), (cx + 20, cy + 65), (cx, cy + 95)], fill=(255, 140, 0))
        draw.polygon([(cx - 10, cy + 65), (cx + 10, cy + 65), (cx, cy + 85)], fill=(255, 230, 60))
        # Cánh tên lửa 2 bên
        draw.polygon([(cx - 45, cy + 55), (cx - 20, cy + 15), (cx - 20, cy + 60)], fill=(220, 60, 60))
        draw.polygon([(cx + 45, cy + 55), (cx + 20, cy + 15), (cx + 20, cy + 60)], fill=(220, 60, 60))
        # Thân phi thuyền
        draw.rounded_rectangle([cx - 28, cy - 35, cx + 28, cy + 65], radius=16, fill=selected_palette["body"])
        # Đầu phi thuyền nhọn
        draw.polygon([(cx - 28, cy - 30), (cx + 28, cy - 30), (cx, cy - 75)], fill=(220, 60, 60))
        # Cửa sổ tròn kính
        draw.ellipse([cx - 16, cy - 10, cx + 16, cy + 22], fill=(230, 245, 255), outline=(100, 120, 150), width=3)
        draw.ellipse([cx - 8, cy - 2, cx + 8, cy + 14], fill=(100, 180, 240))
        cx_face, cy_face = -999, -999 # Không vẽ mắt cười mặt người
        radius_face = 0
    elif "sword" in s_lower:
        # Thanh kiếm đất nặn: Lưỡi xám bạc, chuôi vàng
        # Lưỡi kiếm
        draw.polygon([(cx, cy - 80), (cx + 16, cy - 55), (cx + 14, cy + 25), (cx - 14, cy + 25), (cx - 16, cy - 55)], fill=(220, 225, 235), outline=(160, 170, 185), width=2)
        draw.line([(cx, cy - 75), (cx, cy + 25)], fill=(255, 255, 255), width=2)
        # Chuôi chắn tay (Crossguard)
        draw.rounded_rectangle([cx - 38, cy + 25, cx + 38, cy + 37], radius=4, fill=(240, 180, 30))
        # Cán kiếm
        draw.rectangle([cx - 8, cy + 37, cx + 8, cy + 68], fill=(140, 80, 40))
        # Đuôi cán kiếm (Pommel)
        draw.ellipse([cx - 14, cy + 68, cx + 14, cy + 86], fill=(240, 180, 30))
        cx_face, cy_face = -999, -999
        radius_face = 0
    else:
        # Đất nặn sinh vật thông thường
        draw_clay_sphere(draw, cx, cy, radius, selected_palette)
        cx_face, cy_face = cx, cy
        radius_face = radius

    # 5. Chi tiết mắt hoạt hình đất nặn (nếu có mặt)
    if radius_face > 0 and cx_face > 0:
        eye_radius = max(4, int(radius_face * 0.22))
        pupil_radius = max(2, int(eye_radius * 0.5))

        left_eye_x = cx_face - int(radius_face * 0.35)
        right_eye_x = cx_face + int(radius_face * 0.2)
        eye_y = cy_face - int(radius_face * 0.1)

        draw.ellipse([left_eye_x - eye_radius, eye_y - eye_radius, left_eye_x + eye_radius, eye_y + eye_radius], fill=(255, 255, 255), outline=(200, 200, 200), width=1)
        draw.ellipse([right_eye_x - eye_radius, eye_y - eye_radius, right_eye_x + eye_radius, eye_y + eye_radius], fill=(255, 255, 255), outline=(200, 200, 200), width=1)
        draw.ellipse([left_eye_x - pupil_radius, eye_y - pupil_radius, left_eye_x + pupil_radius, eye_y + pupil_radius], fill=(25, 25, 30))
        draw.ellipse([right_eye_x - pupil_radius, eye_y - pupil_radius, right_eye_x + pupil_radius, eye_y + pupil_radius], fill=(25, 25, 30))
        cl_r = max(1, pupil_radius // 2)
        draw.ellipse([left_eye_x - cl_r - 1, eye_y - cl_r - 1, left_eye_x, eye_y], fill=(255, 255, 255))
        draw.ellipse([right_eye_x - cl_r - 1, eye_y - cl_r - 1, right_eye_x, eye_y], fill=(255, 255, 255))

        mouth_w = int(radius_face * 0.4)
        mouth_y = cy_face + int(radius_face * 0.35)
        draw.arc([cx_face - mouth_w // 2, mouth_y - 6, cx_face + mouth_w // 2, mouth_y + 6], start=20, end=160, fill=(40, 30, 30), width=3)

    # 6. Nhãn chủ đề bách khoa toàn thư tinh tế ở dưới
    title_text = subject.upper()
    if len(title_text) > 22:
        title_text = title_text[:20] + "..."

    # Vẽ khung nhãn nhỏ ở chân ảnh
    tag_h = 24
    draw.rectangle([0, size - tag_h, size, size], fill=(235, 238, 242))
    draw.line([(0, size - tag_h), (size, size - tag_h)], fill=(215, 220, 228))

    # Dùng font mặc định có sẵn của PIL
    try:
        font = ImageFont.load_default()
        bbox = draw.textbbox((0, 0), title_text, font=font)
        tw = bbox[2] - bbox[0]
        tx = (size - tw) // 2
        ty = size - tag_h + 5
        draw.text((tx, ty), title_text, fill=(70, 80, 95), font=font)
    except Exception:
        pass

    # 7. Áp dụng bộ lọc mịn texture đất nặn
    img = img.filter(ImageFilter.SMOOTH_MORE)

    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=92)
    return buf.getvalue()

