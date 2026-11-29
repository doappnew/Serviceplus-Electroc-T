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

  doc.fontSize(11).text("Prestations", { underline: true });
  doc.fontSize(10);
  for (const it of items) {
    doc.text(`${it.label}  —  ${it.quantity} ${it.unit ?? "unité"} x ${fmtPi(it.unit_price_pi)}  =  ${fmtPi(it.total_pi)}`);
  }
  doc.text(`Main-d'œuvre : ${fmtPi(inv.labor_pi)}`);
  if (Number(inv.extra_fees_pi) > 0) doc.text(`Frais supplémentaires : ${fmtPi(inv.extra_fees_pi)}`);
  doc.moveDown();

  doc.fontSize(12).fillColor(NAVY).text(`Montant total : ${fmtPi(inv.total_pi)}`);
  doc.fontSize(10).fillColor("#000");
  doc.text(`Payé : ${fmtPi(inv.paid_pi)}`);
  doc.text(`Solde restant : ${fmtPi(inv.balance_pi)}`);
  doc.text(`Statut du paiement : ${inv.status === "paid" ? "PAYÉ" : "PARTIEL"}`);
  doc.moveDown();

  doc.fontSize(11).text("Paiements Pi", { underline: true });
  doc.fontSize(9);
  for (const p of pays) {
    doc.text(
      `${new Date(p.completed_at).toLocaleDateString("fr-FR")} — ${fmtPi(p.amount_pi)} (${({ deposit: "acompte", balance: "solde", full: "totalité", request_fee: "frais de demande" } as Record<string, string>)[p.kind] ?? p.kind}) — Transaction Pi : ${p.txid ?? "n/d"}`,
    );
  }
  doc.moveDown(2);
  doc.fontSize(8).fillColor("#64748b").text("Tous les montants sont exprimés en Pi (Pi Network).");
  doc.end();
  return true;
}
