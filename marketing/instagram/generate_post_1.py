import os
import math
from PIL import Image, ImageDraw, ImageFont

# Dimensiones estándar para post cuadrado de Instagram
WIDTH, HEIGHT = 1080, 1080
img = Image.new("RGBA", (WIDTH, HEIGHT), "#020617") # Slate 950 base
draw = ImageDraw.Draw(img)

# 1. Fondo con gradiente sutil y glow esmeralda
# Centro superior glow verde (#10b981) difuminado
for r in range(450, 0, -5):
    alpha = int(28 * (1 - r / 450)**2)
    # color esmeralda 16, 185, 129
    draw.ellipse(
        [WIDTH//2 - r, 380 - r, WIDTH//2 + r, 380 + r],
        fill=(16, 185, 129, alpha)
    )

# Cuadrícula sutil técnica de fondo
grid_color = (30, 41, 59, 45) # slate-800 con baja opacidad
grid_step = 60
for x in range(0, WIDTH, grid_step):
    draw.line([(x, 0), (x, HEIGHT)], fill=grid_color, width=1)
for y in range(0, HEIGHT, grid_step):
    draw.line([(0, y), (WIDTH, y)], fill=grid_color, width=1)

# Marco exterior premium
border_color = (51, 65, 85, 160) # slate-700
draw.rectangle([40, 40, WIDTH - 40, HEIGHT - 40], outline=border_color, width=2)
# Acentos en las esquinas
corner_len = 35
corner_color = (16, 185, 129, 255) # emerald-500
# Top-Left
draw.line([(40, 40), (40 + corner_len, 40)], fill=corner_color, width=4)
draw.line([(40, 40), (40, 40 + corner_len)], fill=corner_color, width=4)
# Top-Right
draw.line([(WIDTH - 40, 40), (WIDTH - 40 - corner_len, 40)], fill=corner_color, width=4)
draw.line([(WIDTH - 40, 40), (WIDTH - 40, 40 + corner_len)], fill=corner_color, width=4)
# Bottom-Left
draw.line([(40, HEIGHT - 40), (40 + corner_len, HEIGHT - 40)], fill=corner_color, width=4)
draw.line([(40, HEIGHT - 40), (40, HEIGHT - 40 - corner_len)], fill=corner_color, width=4)
# Bottom-Right
draw.line([(WIDTH - 40, HEIGHT - 40), (WIDTH - 40 - corner_len, HEIGHT - 40)], fill=corner_color, width=4)
draw.line([(WIDTH - 40, HEIGHT - 40), (WIDTH - 40, HEIGHT - 40 - corner_len)], fill=corner_color, width=4)

# Cargar fuentes
font_bold_path = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
font_reg_path = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"

font_badge = ImageFont.truetype(font_bold_path, 22)
font_quote = ImageFont.truetype(font_bold_path, 42)
font_punch = ImageFont.truetype(font_bold_path, 48)
font_sub = ImageFont.truetype(font_reg_path, 26)
font_feature_bold = ImageFont.truetype(font_bold_path, 26)
font_footer = ImageFont.truetype(font_bold_path, 24)

# 2. Header: Logo e Insignia
try:
    logo = Image.open("frontend/public/logo-full.png").convert("RGBA")
    # Redimensionar logo proporcionalmente
    logo_w = 260
    logo_h = int(logo.height * (logo_w / logo.width))
    logo = logo.resize((logo_w, logo_h), Image.Resampling.LANCZOS)
    img.paste(logo, (WIDTH//2 - logo_w//2, 85), logo)
except Exception as e:
    print(f"Logo error: {e}")

# Badge de dolor
badge_text = "❌ EL DOLOR N°1 DE TODO COMPLEJO"
badge_bbox = font_badge.getbbox(badge_text)
badge_w = badge_bbox[2] - badge_bbox[0]
badge_h = badge_bbox[3] - badge_bbox[1]
bx = WIDTH//2 - badge_w//2 - 24
by = 225
draw.rounded_rectangle([bx, by, bx + badge_w + 48, by + badge_h + 22], radius=14, fill=(239, 68, 68, 30), outline=(239, 68, 68, 180), width=2)
draw.text((bx + 24, by + 10), badge_text, font=font_badge, fill="#f87171")

# 3. Card central oscura con borde difuminado
card_top = 295
card_bottom = 675
card_left = 80
card_right = WIDTH - 80
draw.rounded_rectangle([card_left, card_top, card_right, card_bottom], radius=24, fill=(15, 23, 42, 230), outline=(51, 65, 85, 200), width=2)

# Texto de la cita ("Guardame la cancha...")
t1 = '“Guardame la cancha,'
t2 = 'que ya te paso la seña...”'
w1 = font_quote.getbbox(t1)[2] - font_quote.getbbox(t1)[0]
w2 = font_quote.getbbox(t2)[2] - font_quote.getbbox(t2)[0]
draw.text((WIDTH//2 - w1//2, card_top + 45), t1, font=font_quote, fill="#f8fafc")
draw.text((WIDTH//2 - w2//2, card_top + 105), t2, font=font_quote, fill="#f8fafc")

# Línea divisoria elegante
draw.line([(WIDTH//2 - 120, card_top + 185), (WIDTH//2 + 120, card_top + 185)], fill=(239, 68, 68, 180), width=3)

# El remate (Punchline)
p1 = '...Y A LAS 20:00 HS'
p2 = 'LA CANCHA QUEDA VACÍA.'
wp1 = font_punch.getbbox(p1)[2] - font_punch.getbbox(p1)[0]
wp2 = font_punch.getbbox(p2)[2] - font_punch.getbbox(p2)[0]
draw.text((WIDTH//2 - wp1//2, card_top + 215), p1, font=font_punch, fill="#ef4444")
draw.text((WIDTH//2 - wp2//2, card_top + 280), p2, font=font_punch, fill="#fca5a5")

# 4. Solución TurnosFlow (Caja Esmeralda de Alto Valor)
sol_top = 705
sol_bottom = 895
draw.rounded_rectangle([card_left, sol_top, card_right, sol_bottom], radius=20, fill=(6, 78, 59, 100), outline=(16, 185, 129, 220), width=2)

sol_title = "CON TURNOSFLOW BLINDÁS TUS INGRESOS:"
w_st = font_feature_bold.getbbox(sol_title)[2] - font_feature_bold.getbbox(sol_title)[0]
draw.text((WIDTH//2 - w_st//2, sol_top + 24), sol_title, font=font_feature_bold, fill="#34d399")

# Items de valor
item1 = "✓ Seña cobrada al instante 24/7 con Mercado Pago"
item2 = "✓ Turno bloqueado y confirmado sin intervención manual"
item3 = "✓ Vales digitales automáticos si llueve o se cancela"

draw.text((card_left + 45, sol_top + 72), item1, font=font_sub, fill="#f1f5f9")
draw.text((card_left + 45, sol_top + 112), item2, font=font_sub, fill="#f1f5f9")
draw.text((card_left + 45, sol_top + 152), item3, font=font_sub, fill="#f1f5f9")

# 5. Footer / Call to action
cta_text = "🚀 PROBÁ 30 DÍAS GRATIS  •  @turnosflow.oficial"
w_cta = font_footer.getbbox(cta_text)[2] - font_footer.getbbox(cta_text)[0]
draw.text((WIDTH//2 - w_cta//2, 940), cta_text, font=font_footer, fill="#94a3b8")

# Guardar imagen final
out_path = "marketing/instagram/post_1_senas_anti_clavadas.png"
img_rgb = img.convert("RGB")
img_rgb.save(out_path, quality=95)
print(f"Imagen generada con éxito en: {out_path}")
