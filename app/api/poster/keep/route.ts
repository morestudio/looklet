// /api/poster/keep — เก็บภาพบนเวทีไว้ในภาพที่สร้างแล้วโดยไม่ใช้ AI (ผู้ใช้ 30 พ.ย.: เลือกฉาก + กราฟิกแล้วบางทีไม่อยากสร้าง แต่อยากเก็บไว้)
// หน้าเว็บส่งภาพพื้น (รูปฉาก/รูปทั้งรูปของผู้ใช้ + ตัวหลักที่ตัดแล้ว ณ ที่ที่วาง ไม่มีตัวหนังสือ) + กราฟิก · ไม่เรียก AI ไม่นับโทเคน
// เก็บเหมือนภาพจาก AI (page: 'poster' + กราฟิกติดกับภาพ แก้/ดาวน์โหลด/ลบได้เหมือนกัน) · posterKept = ไม่ได้ทำจาก AI (ไม่เตือนย้ายกราฟิก)
import sharp from 'sharp';
import { canUsePoster } from '@/lib/account';
import { aspectRatio, isPosterAspect, readGraphic } from '@/lib/poster';
import { errorResponse, json, post } from '@/lib/route';
import { saveImage } from '@/lib/storage';

const MAX_B64 = 4_000_000; // ~3 MB JPEG (ทั้ง request ต้องไม่เกิน 4.5 MB ของ Vercel) · หน้าเว็บย่อคุณภาพลงจนพอดี
const keyOk = (k: unknown): k is string => typeof k === 'string' && k.length <= 260 && /^[\w:|,.-]+$/.test(k);

export const POST = post(async (req) => {
  if (!canUsePoster()) return errorResponse(403, 'หน้าโปสเตอร์ยังเปิดเฉพาะผู้ดูแล');
  if (!isPosterAspect(req.aspect)) return errorResponse(400, 'เลือกขนาดโปสเตอร์ก่อน');
  const b64 = req.image;
  if (typeof b64 !== 'string' || b64.length > MAX_B64 || !/^[a-zA-Z0-9+/]+={0,2}$/.test(b64))
    return errorResponse(400, 'รูปใหญ่เกินไปหรือไม่ถูกต้อง');
  const meta = await sharp(Buffer.from(b64, 'base64'))
    .metadata()
    .catch(() => null);
  if (!meta?.width || !meta.height || meta.format !== 'jpeg') return errorResponse(400, 'รูปไม่ถูกต้อง');
  if (Math.abs(meta.width / meta.height / aspectRatio(req.aspect) - 1) > 0.02)
    return errorResponse(400, 'สัดส่วนรูปไม่ตรงกับขนาดโปสเตอร์');
  const graphic = req.graphic == null ? null : readGraphic(req.graphic, req.aspect);
  const caption = 'โปสเตอร์ · รูปของฉัน (ไม่ใช้ AI)';
  const src = await saveImage({ area: 'results' }, b64, 'image/jpeg', {
    caption,
    page: 'poster',
    finish: 'off',
    posterKept: true,
    ...(keyOk(req.key) ? { posterLayout: req.key } : {}),
    ...(graphic ? { posterGraphic: JSON.stringify(graphic) } : {}),
  });
  return json(200, { src, caption });
});
