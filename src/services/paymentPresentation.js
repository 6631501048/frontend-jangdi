import { paymentStatus } from './finance';

// Display-only helpers; amounts and transitions stay server-owned.
export function paymentPresentation(status, role, hasPayoutSlip = false) {
  const hirer = role === 'hirer';
  return ({
    pending: { label: hirer ? 'รอคุณชำระเงิน' : 'รอผู้ว่าจ้างชำระ', tone: 'warning', hint: hirer ? 'เปิดงานเพื่อตรวจยอดและชำระเงิน' : 'ยังไม่ใช่ค่าจ้างที่บันทึกจ่ายให้คุณ' },
    awaiting_verification: { label: 'รอผู้ดูแลตรวจสลิป', tone: 'info', hint: 'ส่งหลักฐานแล้ว รอผลตรวจสอบจากผู้ดูแล' },
    slip_rejected: { label: hirer ? 'ต้องส่งสลิปใหม่' : 'รอผู้ว่าจ้างส่งสลิปใหม่', tone: 'danger', hint: hirer ? 'ตรวจเหตุผลในรายละเอียด ก่อนส่งหลักฐานใหม่' : 'รอผู้ว่าจ้างแก้ไขหลักฐานก่อนดำเนินงานต่อ' },
    held: { label: hirer ? 'ชำระแล้ว · รอตรวจรับงาน' : 'ชำระแล้ว · รอส่งมอบงาน', tone: 'info', hint: hirer ? 'ติดตามงานและตรวจหลักฐาน ก่อนยืนยันรับงาน' : 'ส่งหลักฐานเมื่อทำงานเสร็จ ยอดนี้ยังไม่ใช่ค่าจ้างรับแล้ว' },
    payout_pending: { label: 'งานเสร็จ · รอจ่ายค่าจ้าง', tone: 'warning', hint: hirer ? 'คุณตรวจรับแล้ว รอผู้ดูแลบันทึกจ่ายค่าจ้าง' : 'ผู้ว่าจ้างตรวจรับแล้ว รอผู้ดูแลจ่ายค่าจ้างและแนบหลักฐาน' },
    disputed: { label: 'รอพิจารณาคืนเงิน', tone: 'warning', hint: 'งานและค่าจ้างพักไว้ระหว่างผู้ดูแลตรวจสอบคำขอ' },
    refund_pending: { label: 'อนุมัติแล้ว · รอคืนเงิน', tone: 'warning', hint: 'อนุมัติคำขอแล้ว ยังต้องรอบันทึกคืนเงินพร้อมหลักฐาน' },
    refunded: { label: hirer ? 'คืนเงินให้คุณแล้ว' : 'คืนเงินให้ผู้ว่าจ้างแล้ว', tone: 'neutral', hint: hirer ? 'เปิดรายการเพื่อตรวจจำนวนและหลักฐานคืนเงิน' : 'รายการนี้ไม่ถือเป็นค่าจ้างที่คุณได้รับ' },
    released: hasPayoutSlip ? { label: hirer ? 'บันทึกจ่ายให้ผู้รับจ้างแล้ว' : 'บันทึกจ่ายค่าจ้างแล้ว', tone: 'success', hint: 'มีหลักฐานการจ่ายค่าจ้างให้เปิดตรวจสอบ' } : { label: 'รอตรวจหลักฐานจ่ายค่าจ้าง', tone: 'warning', hint: 'รายการเดิมยังไม่มีหลักฐาน กรุณาให้ผู้ดูแลตรวจสอบ' },
  })[status] || { label: paymentStatus(status), tone: 'neutral', hint: 'เปิดรายละเอียดงานเพื่อตรวจสอบสถานะล่าสุด' };
}
export function visiblePaymentEvidence(tx, role) {
  const items = [];
  if (role === 'hirer' && tx.hasInboundSlip) items.push({ direction: 'inbound', label: 'หลักฐานที่คุณชำระ' });
  if (tx.hasPayoutSlip) items.push({ direction: 'payout', label: 'หลักฐานจ่ายค่าจ้าง' });
  if (role === 'hirer' && tx.hasRefundSlip) items.push({ direction: 'refund', label: 'หลักฐานคืนเงินให้คุณ' });
  return items;
}
export const paymentModeLabel = mode => ({ stripe_test: 'Stripe ทดสอบ', slip_demo: 'สลิปทดสอบ', manual: 'โอนด้วยตนเอง', demo: 'รายการจำลอง' })[mode] || 'รายการจำลอง';
