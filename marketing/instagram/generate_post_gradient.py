import os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

WIDTH, HEIGHT = 1080, 1080

# 1. Fondo gradiente de estudio fotográfico ultramoderno (Sin cuadrículas, sin rayas)
# Colores profundos de alta gama: azul marino noche oscuro (#030712) a carbón (#090d16)
base = Image.new("RGBA", (WIDTH, HEIGHT), (3, 7, 18, 255))
draw = ImageDraw.Draw(base)

# Glow ambiental orgánico difuminado esmeralda / cian en la parte central
for r in range(500, 0, -8):
    alpha = int(22 * (1 - r / 500)**1.8)
    draw.ellipse([WIDTH//2 - r, 450 - r, WIDTH//2 + r, 450 + r], fill=(16, 185, 129, alpha))

for r in range(350, 0, -8):
    alpha = int(14 * (1 - r / 350)**2)
    draw.ellipse([WIDTH//2 + 100 - r, 350 - r, WIDTH//2 + 100 + r, 350 + r], fill=(6, 182, 212, alpha))

# Marco sutil sin acentos en las esquinas, ultra limpio
draw.rounded_rectangle([30, 30, WIDTH - 30, HEIGHT - 30], radius=28, outline=(30, 41, 59, 120), width=1)

# Fuentes
font_bold_path = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
font_reg_path = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"

font_badge = ImageFont.truetype(font_bold_path, 20)
font_quote = ImageFont.truetype(font_bold_path, 40)
font_punch = ImageFont.truetype(font_bold_path, 46)
font_sub = ImageFont.truetype(font_reg_path, 25)
font_feature_bold = ImageFont.truetype(font_bold_path, 25)
font_footer = ImageFont.truetype(font_bold_path, 22)

# 2. Logo TurnosFlow
logo = Image.open("frontend/public/logo-full.png").convert("RGBA")
logo_w = 260
logo_h = int(logo.height * (logo_w / logo.width))
logo = logo.resize((logo_w, logo_h), Image.Resampling.LANCZOS)
base.paste(logo, (WIDTH//2 - logo_w//2, 80), logo)

# Badge superior tipo cápsula
badge_text = "❌ EL DOLOR N°1 DE TODO COMPLEJO"
badge_bbox = font_badge.getbbox(badge_text)
bw = badge_bbox[2] - badge_bbox[0]
bh = badge_bbox[3] - badge_bbox[1]
bx = WIDTH//2 - bw//2 - 22
by = 220
draw.rounded_rectangle([bx, by, bx + bw + 44, by + bh + 20], radius=50, fill=(239, 68, 68, 25), outline=(239, 68, 68, 140), width=1)
draw.text((bx + 22, by + 10), badge_text, font=font_badge, fill="#f87171")

# 3. Card central oscura limpia
card_left = 75
card_right = WIDTH - 75
card_top = 285
card_bottom = 665
draw.rounded_rectangle([card_left, card_top, card_right, card_bottom], radius=24, fill=(11, 15, 25, 230), outline=(30, 41, 59, 200), width=1)

t1 = '“Guardame la cancha,'
t2 = 'que ya te paso la seña...”'
w1 = font_quote.getbbox(t1)[2] - font_quote.getbbox(t1)[0]
w2 = font_quote.getbbox(t2)[2] - font_quote.getbbox(t2)[0]
draw.text((WIDTH//2 - w1//2, card_top + 45), t1, font=font_quote, fill="#ffffff")
draw.text((WIDTH//2 - w2//2, card_top + 105), t2, font=font_quote, fill="#ffffff")

draw.line([(WIDTH//2 - 100, card_top + 185), (WIDTH//2 + 100, card_top + 185)], fill=(239, 68, 68, 160), width=3)

p1 = '...Y A LAS 20:00 HS'
p2 = 'LA CANCHA QUEDA VACÍA.'
wp1 = font_punch.getbbox(p1)[2] - font_punch.getbbox(p1)[0]
wp2 = font_punch.getbbox(p2)[2] - font_punch.getbbox(p2)[0]
draw.text((WIDTH//2 - wp1//2, card_top + 215), p1, font=font_punch, fill="#f87171")
draw.text((WIDTH//2 - wp2//2, card_top + 280), p2, font=font_punch, fill="#fca5a5")

# 4. Caja de solución verde esmeralda translúcida
sol_top = 695
sol_bottom = 890
draw.rounded_rectangle([card_left, sol_top, card_right, sol_bottom], radius=20, fill=(6, 78, 59, 110), outline=(16, 185, 129, 200), width=1)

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

out_path = "marketing/instagram/post_1_gradiente_limpio.png"
base.convert("RGB").save(out_path, quality=95)
print(f"Post gradiente limpio generado en: {out_path}")
