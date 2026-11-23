# 参考图生成记录

日期：2026-10-26。方法：内置 `image_gen`，新建一张不透明横向参考板。
没有提供或上传已有图片，没有调用额外 CLI 或其他图片服务。

## 结果

调用返回 HTTP 404：`integrate.api.nvidia.com: 404 Not Found: 404 page not found`。
没有获得图片文件，没有复制、裁切或接入素材；没有成功的模型或输出版本可以记录。
不把这次失败写成内容拒绝，也没有据此改变提示词或尝试其他服务。

恢复路径：内置服务可用后重新执行；若明确选择 CLI/API 路径，需要单独确认，
并在本机配置所需凭据，不在聊天中发送密钥。当前尚未选择或执行该路径。

## 2026-10-27 透明抠图重试

用户提供六张原图后，用内置 `image_gen` 对伙伴原图请求真正的 RGBA 透明背景。
调用仍返回 HTTP 404：`integrate.api.nvidia.com: 404 Not Found: 404 page not found`，
没有产生新图。随后没有继续重试该服务，改用 Pillow 从原图本地裁切。
实际文件、参数与校验值见 `runtime-assets.md`。这条本地路径不产生新的 AI 图片。

## 本次实际提示词

```text
Use case: stylized-concept.
Create ONE high-quality cohesive visual-development reference board, landscape 3:2, for an original iPad children's English sing-to-play game. This is an ART DIRECTION PROPOSAL, not a production sprite sheet or an actual UI screenshot. The established game is a friendly Halloween adventure: the player protects a crystal while friendly-looking cartoon zombies move right-to-left through three straight horizontal lanes, and singing creates defensive towers. Audience age 5–12. Bright, welcoming storybook adventure, not horror, not dark purple fantasy.

Composition: warm ivory presentation board with generous clean margins. Upper two-thirds: one large illustrated example playfield, slightly elevated side view, three clearly separated horizontal moss-green paths going from left to right, one luminous cyan faceted crystal at the shared far left, a few small gold star-lantern defensive towers on the left of the lanes, friendly small green zombies and one soft white ghost on the right facing left. Rounded pumpkin decorations and amber lanterns at the OUTER edges only. Soft teal woodland canopy, sky light and small warm lights. Central playfield stays spacious and visually quiet; absolutely no perspective-converging lanes or dense clutter. This example shows visual language only; do not draw text labels, lyrics, buttons, progress bars, score, life counters, or any existing game UI.

Lower third: a clean visual lineup with consistent scale and lighting, showing five isolated concept studies: (1) a distinctive tiny cream-and-teal magical companion, pear-shaped body, two asymmetrical leaf-like ears, a warm amber scarf, simple kind face, open encouraging gesture; (2) a floating cyan faceted crystal on a low rounded stone base; (3) a gold five-point star inside a compact teal lantern tower on a mossy base, NOT a face-shaped plant and not a cannon; (4) a playful rounded mint-green little zombie wearing an oversized apricot patchwork coat, intact face, simple friendly expression, blunt mitten hands, no wounds; (5) a soft cream-white ghost with a scalloped cloth outline and very simple playful face. Under the lineup a small unlabelled row of seven color swatches: deep ink teal, lake teal, mint, parchment, warm gold, pumpkin orange, crystal cyan.

Style: crafted 2D/2.5D storybook game illustration with broad clean silhouettes, subtle painted texture, simplified forms that remain legible at 56–80 pixels, minimal internal details, rounded corners, soft volumetric shading and a consistent upper-left light source. Teal and mint environment, cream highlights, warm gold energy accents, orange seasonal accents. Shapes are distinct even in greyscale; color is not the only identity cue. Keep the companion visually distinct from the ghost and from towers.

Constraints: original designs, no resemblance to established franchise characters, no reference to artists, no brand, no logos, no watermark, no mock device frame, no written text, no Chinese characters, no song lyrics, no violence, no blood, no bones, no skulls, no sharp teeth, no firearms, no threatening expressions, no photo realism, no shiny plastic toy aesthetic. Make the art polished and charming but avoid excessive ornament. This is a single unified reference board, not separate final deliverable assets.
```
