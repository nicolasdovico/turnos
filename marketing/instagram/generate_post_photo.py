import os
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance

WIDTH, HEIGHT = 1080, 1080

# 1. Cargar fotografía real de cancha nocturna iluminada
bg_photo_path = "docs/cancha_nocturna_led.jpg"
if not os.path.exists(bg_photo_path):
    bg_photo_path = "backend/storage/app/public/tenants/padelpro/branding/portada.jpg"

base_img = Image.open(bg_photo_path).convert("RGBA")

# Recortar y escalar al centro para 1080x1080
w_orig, h_orig = base_img.size
aspect = w_orig / h_orig
if aspect > 1: # más ancha que alta
    new_h = HEIGHT
    new_w = int(HEIGHT * aspect)
    base_img = base_img.resize((new_w, new_h), Image.Resampling.LANCZOS)
    left = (new_w - WIDTH) // 2
    base_img = base_img.crop((left, 0, left + WIDTH, HEIGHT))
else:
    new_w = WIDTH
    new_h = int(WIDTH / aspect)
    base_img = base_img.resize((new_w, new_h), Image.Resampling.LANCZOS)
    top = (new_h - HEIGHT) // 2
    base_img = base_img.crop((0, top, WIDTH, top + HEIGHT))

# Ligero desenfoque de fondo para dar profundidad de campo y destacar la tipografía
blurred_bg = base_img.filter(ImageFilter.GaussianBlur(radius=4))

# 2. Capa oscura cinematográfica (Dark overlay con gradiente suave)
overlay = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
draw_ov = ImageDraw.Draw(overlay)

# Gradiente vertical de alto contraste (Slate 950 / Negro con tinte azul oscuro)
for y in range(HEIGHT):
    # Opacidad variable: más oscuro arriba y en el centro para leer texto
    ratio = y / HEIGHT
    # 80% a 92% de opacidad para que la cancha se vea de fondo con clima deportivo nocturno
    alpha = int(195 + 40 * math_sin(ratio)) if 'math_sin' in globals() else int(200 + 40 * (y/HEIGHT))
    # Tinte slate 950: 2, 6, 23
    draw_ov.line([(0, y), (WIDTH, y)], fill=(2, 6, 23, alpha))

final_img = Image.alpha_composite(blurred_bg, overlay)
draw = ImageDraw.Draw(final_img)

# Glow esmeralda muy tenue en la parte inferior
for r in range(350, 0, -10):
    a = int(18 * (1 - r / 350))
    draw.ellipse([WIDTH//2 - r, 820 - r, WIDTH//2 + r, 820 + r], fill=(16, 185, 129, a))

# Fuentes
font_bold_path = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
font_reg_path = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"

font_badge = ImageFont.truetype(font_bold_path, 20)
font_quote = ImageFont.truetype(font_bold_path, 40)
font_punch = ImageFont.truetype(font_bold_path, 46)
font_sub = ImageFont.truetype(font_reg_path, 25)
font_feature_bold = ImageFont.truetype(font_bold_path, 25)
font_footer = ImageFont.truetype(font_bold_path, 23)

# 3. Logo TurnosFlow en cabecera
logo = Image.open("frontend/public/logo-full.png").convert("RGBA")
logo_w = 270
logo_h = int(logo.height * (logo_w / logo.width))
logo = logo.resize((logo_w, logo_h), Image.Resampling.LANCZOS)
final_img.paste(logo, (WIDTH//2 - logo_w//2, 80), logo)

# Badge superior
badge_text = "❌ EL DOLOR N°1 DE TODO COMPLEJO"
badge_bbox = font_badge.getbbox(badge_text)
bw = badge_bbox[2] - badge_bbox[0]
bh = badge_bbox[3] - badge_bbox[1]
bx = WIDTH//2 - bw//2 - 20
by = 220
draw.rounded_rectangle([bx, by, bx + bw + 40, by + bh + 20], radius=12, fill=(239, 68, 68, 35), outline=(239, 68, 68, 180), width=2)
draw.text((bx + 20, by + 9), badge_text, font=font_badge, fill="#fca5a5")

# 4. Tarjeta Glassmorphic translúcida central
card_left = 75
card_right = WIDTH - 75
card_top = 285
card_bottom = 665
# Rectángulo con fondo semitransparente oscuro y borde elegante
draw.rounded_rectangle([card_left, card_top, card_right, card_bottom], radius=24, fill=(15, 23, 42, 190), outline=(51, 65, 85, 210), width=2)

t1 = '“Guardame la cancha,'
t2 = 'que ya te paso la seña...”'
w1 = font_quote.getbbox(t1)[2] - font_quote.getbbox(t1)[0]
w2 = font_quote.getbbox(t2)[2] - font_quote.getbbox(t2)[0]
draw.text((WIDTH//2 - w1//2, card_top + 45), t1, font=font_quote, fill="#ffffff")
draw.text((WIDTH//2 - w2//2, card_top + 105), t2, font=font_quote, fill="#ffffff")

# Separador
draw.line([(WIDTH//2 - 100, card_top + 185), (WIDTH//2 + 100, card_top + 185)], fill=(239, 68, 68, 200), width=3)

# Punchline en rojo fuerte con excelente legibilidad
p1 = '...Y A LAS 20:00 HS'
p2 = 'LA CANCHA QUEDA VACÍA.'
wp1 = font_punch.getbbox(p1)[2] - font_punch.getbbox(p1)[0]
wp2 = font_punch.getbbox(p2)[2] - font_punch.getbbox(p2)[0]
draw.text((WIDTH//2 - wp1//2, card_top + 215), p1, font=font_punch, fill="#f87171")
draw.text((WIDTH//2 - wp2//2, card_top + 280), p2, font=font_punch, fill="#fca5a5")

# 5. Caja de solución verde esmeralda translúcida
sol_top = 695
sol_bottom = 890
draw.rounded_rectangle([card_left, sol_top, card_right, sol_bottom], radius=20, fill=(6, 78, 59, 130), outline=(16, 185, 129, 230), width=2)

sol_title = "CON TURNOSFLOW BLINDÁS TUS INGRESOS:"
w_st = font_feature_bold.getbbox(sol_title)[2] - font_feature_bold.getbbox(sol_title)[0]
draw.text((WIDTH//2 - w_st//2, sol_top + 24), sol_title, font=font_feature_bold, fill="#34d399")

item1 = "✓ Seña cobrada al instante 24/7 con Mercado Pago"
item2 = "✓ Turno bloqueado y confirmado sin intervención manual"
item3 = "✓ Vales digitales automáticos si llueve o se cancela"

draw.text((card_left + 40, sol_top + 72), item1, font=font_sub, fill="#f8fafc")
draw.text((card_left + 40, sol_top + 112), item2, font=font_sub, fill="#f8fafc")
draw.text((card_left + 40, sol_top + 152), item3, font=font_sub, fill="#f8fafc")

# Footer
cta_text = "🚀 PROBÁ 30 DÍAS GRATIS  •  @turnosflow.oficial"
w_cta = font_footer.getbbox(cta_text)[2] - font_footer.getbbox(cta_text)[0]
draw.text((WIDTH//2 - w_cta//2, 935), cta_text, font=font_footer, fill="#94a3b8")

out_path = "marketing/instagram/post_1_cancha_real.png"
final_img.convert("RGB").save(out_path, quality=95)
print(f"Post con foto real generado en: {out_path}")
