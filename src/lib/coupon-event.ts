export function couponReadyEvent(
  baseURL: string,
  eventId: string,
  coupon: {
    id: string;
    number: string;
    token: string;
    status: string;
    campaign_id: string;
  },
) {
  const base = baseURL.replace(/\/$/, "");
  return {
    event_id: eventId,
    type: "coupon.ready",
    coupon: {
      id: coupon.id,
      number: coupon.number,
      status: coupon.status,
      campaign_id: coupon.campaign_id,
      verification_url: `${base}/verify/${coupon.token}`,
      pdf_url: `${base}/api/coupon?token=${coupon.token}`,
      image_url: `${base}/api/coupon?format=png&token=${coupon.token}`,
      file_name: `${coupon.number}.pdf`,
      mime_type: "application/pdf",
    },
  };
}
