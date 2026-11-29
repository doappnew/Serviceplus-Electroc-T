import PDFDocument from "pdfkit";
import type { Response } from "express";
import { q, q1 } from "./db.js";

// Format d'affichage : toujours "x Pi", jamais d'autre devise.
export const fmtPi = (v: string | number) => {
  const [w, f = ""] = String(v).split(".");
  const frac = f.replace(/0+$/, "");
  return `${w}${frac ? "." + frac : ""} Pi`;
};

const NAVY = "#0b1f4b";
const YELLOW = "#f5c400";

/** Génère la facture PDF (ou le reçu) d'un devis payé, intégralement en Pi. */
export async function streamInvoicePdf(res: Response, invoiceId: string, mode: "invoice" | "receipt") {
  const inv = await q1(
    `SELECT i.*, r.reference, r.description AS request_description, r.full_name, r.phone, r.city, r.district, r.address,
            u.pi_username, qt.number AS quote_number, qt.labor_pi, qt.extra_fees_pi, qt.materials_pi, qt.deposit_pi
       FROM invoices i
       JOIN service_requests r ON r.id=i.request_id
       JOIN users u ON u.id=i.user_id
       JOIN quotes qt ON qt.id=i.quote_id
      WHERE i.id=$1`,
    [invoiceId],
  );
  if (!inv) return null;
  const items = await q("SELECT * FROM quote_items WHERE quote_id=$1", [inv.quote_id]);
  const pays = await q(
    "SELECT * FROM payments WHERE quote_id=$1 AND status='completed' ORDER BY completed_at",
    [inv.quote_id],
  );

  const doc = new PDFDocument({ size: "A4", margin: 48 });
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${mode === "invoice" ? "facture" : "recu"}-${inv.number}.pdf"`,
  );
  doc.pipe(res);

  // En-tête (logo textuel : éclair + maison)
  doc.rect(0, 0, 595, 90).fill(NAVY);
  // Éclair dessiné (la police standard du PDF ne contient pas l'emoji ⚡).
  doc.polygon([62, 22], [48, 52], [58, 52], [53, 72], [74, 38], [63, 38], [70, 22]).fill(YELLOW);
  doc.fillColor("#ffffff").fontSize(20).text("SERVICESPLUS ELECTRIC", 88, 30, { continued: false });
  doc.fontSize(9).fillColor("#cbd5e1").text("Votre partenaire en électricité générale", 88, 62);
  doc.fillColor("#000000");

  doc.fontSize(16).text(mode === "invoice" ? `FACTURE ${inv.number}` : `REÇU — ${inv.number}`, 48, 110);
  doc.fontSize(10).fillColor("#334155");
  doc.text(`Date : ${new Date(inv.issued_at).toLocaleDateString("fr-FR")}`);
  doc.text(`Référence demande : ${inv.reference}   |   Devis : ${inv.quote_number}`);
  doc.moveDown();
  doc.fillColor("#000").fontSize(11).text("Client", { underline: true });
  doc.fontSize(10).text(`${inv.full_name} — ${inv.phone}`);
  doc.text(`${inv.address}, ${inv.district}, ${inv.city}`);
  doc.text(`Identifiant Pi : ${inv.pi_username}`);
  doc.moveDown();

  // ---- Tableaux (équipements, totaux, paiements) ----
  const X0 = 48, W = 499, BOTTOM = 790;
  type Align = "left" | "right" | "center";
  const drawTable = (headers: string[], widths: number[], aligns: Align[], rows: string[][], opts: { boldLast?: boolean } = {}) => {
    const header = (y: number) => {
      doc.rect(X0, y, W, 20).fill(NAVY);
      doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(9);
      let x = X0;
      headers.forEach((h, i) => { doc.text(h, x + 5, y + 6, { width: widths[i] - 10, align: aligns[i], lineBreak: false }); x += widths[i]; });
      doc.font("Helvetica").fillColor("#000000");
      return y + 20;
    };
    let y = header(doc.y + 4);
    rows.forEach((row, ri) => {
      doc.font(opts.boldLast && ri === rows.length - 1 ? "Helvetica-Bold" : "Helvetica").fontSize(9);
      const h = Math.max(20, ...row.map((c, i) => doc.heightOfString(c, { width: widths[i] - 10 }) + 10));
      if (y + h > BOTTOM) { doc.addPage(); y = header(48); doc.font("Helvetica").fontSize(9); }
      if (ri % 2 === 1) doc.rect(X0, y, W, h).fill("#f1f5f9");
      doc.fillColor("#000000");
      let x = X0;
      row.forEach((c, i) => { doc.text(c, x + 5, y + 5, { width: widths[i] - 10, align: aligns[i] }); x += widths[i]; });
      // cadre : ligne basse + séparateurs de colonnes
      doc.lineWidth(0.5).strokeColor("#cbd5e1");
      doc.moveTo(X0, y + h).lineTo(X0 + W, y + h).stroke();
      let cx = X0; doc.moveTo(cx, y).lineTo(cx, y + h).stroke();
      widths.forEach((w) => { cx += w; doc.moveTo(cx, y).lineTo(cx, y + h).stroke(); });
      y += h;
    });
    doc.font("Helvetica").fillColor("#000000");
    doc.x = X0; doc.y = y + 12;
  };
  const num = (v: string | number) => fmtPi(v).replace(" Pi", "");

  doc.fontSize(11).fillColor("#000").text("Détail des équipements et prestations", X0);
  drawTable(
    ["Équipement / prestation", "Qté", "Unité", "Prix unitaire (Pi)", "Total (Pi)"],
    [219, 45, 65, 90, 80],
    ["left", "center", "center", "right", "right"],
    items.length
      ? items.map((it: any) => [String(it.label), String(it.quantity), String(it.unit ?? "unité"), num(it.unit_price_pi), num(it.total_pi)])
      : [["Aucun équipement", "", "", "", ""]],
  );

  doc.fontSize(11).fillColor("#000").text("Récapitulatif", X0);
  const recap: string[][] = [["Matériel (équipements)", num(inv.materials_pi ?? 0)], ["Main-d'œuvre", num(inv.labor_pi)]];
  if (Number(inv.extra_fees_pi) > 0) recap.push(["Frais supplémentaires", num(inv.extra_fees_pi)]);
  recap.push(["Montant total", num(inv.total_pi)], ["Payé", num(inv.paid_pi)], ["Solde restant", num(inv.balance_pi)]);
  recap.push(["Statut du paiement", inv.status === "paid" ? "PAYÉ" : "PARTIEL"]);
  drawTable(["Désignation", "Montant (Pi)"], [379, 120], ["left", "right"], recap);

  doc.fontSize(11).fillColor("#000").text("Paiements Pi", X0);
  const kinds: Record<string, string> = { deposit: "Acompte", balance: "Solde", full: "Totalité", request_fee: "Frais de demande" };
  drawTable(
    ["Date", "Type", "Montant (Pi)", "Transaction Pi"],
    [70, 80, 90, 259],
    ["left", "left", "right", "left"],
    pays.length ? pays.map((p: any) => [new Date(p.completed_at).toLocaleDateString("fr-FR"), kinds[p.kind] ?? p.kind, num(p.amount_pi), String(p.txid ?? "n/d")]) : [["", "Aucun paiement", "", ""]],
  );
  doc.fontSize(8).fillColor("#64748b").text("Tous les montants sont exprimés en Pi (Pi Network).");
  doc.end();
  return true;
}
