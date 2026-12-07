// DATELE TALE. Modifică doar textul dintre ghilimele. Ce rămâne gol nu apare pe site
// (în paginile legale, câmpurile goale apar marcate „de completat”).
window.ARTNODE = {
  // --- LANSARE ---
  // "da" = comenzile sunt închise: artnode.md duce la pagina de așteptare (/asteptare: generator gratuit + înscriere pe listă),
  //        coșul dispare și serverul refuză comenzile. La lansare scrie "" (gol) și comenzile se deschid.
  modAsteptare: "da",

  // --- PREȚURI (lei). Le folosește și serverul ca să verifice comenzile. ---
  pretMono: "900",        // portret mono, 60 cm
  pretColorUna: "1549",   // portret color, o singură trecere pe culoare
  pretColorMulte: "1799", // portret color, mai multe treceri pe culoare
  supraFire: "100",       // supliment peste pragul de fire
  pragFire: "4000",       // de la câte fire se adaugă suplimentul

  // --- VÂNZĂTORUL (obligatoriu pe site: Legea 284/2004 privind comerțul electronic) ---
  vanzator: "Întreprinzător individual ANDREEV ROMAN",        // denumirea completă, ex: "Î.I. Nume Prenume" sau "ArtNode S.R.L."
  idno: "1026023005009",            // codul fiscal / IDNO (13 cifre)
  adresaJuridica: "s. Zahareuca, r-nul Telenești, Republica Moldova",  // adresa juridică, ex: "or. Chișinău, str. Exemplu 1, ap. 2"
  telefon: "078 135 007",         // ex: "+373 60 000 000" (apare și la Contact)
  email: "contact@artnode.md",           // email public de contact, ex: "contact@artnode.md" (apare și la Contact)
  autorizatie: "",     // opțional: licență / autorizație / patentă, dacă ai, ex: "Patenta nr. ... din ..."

  // --- LIVRARE ȘI TERMENE ---
  termen: "5–10 zile lucrătoare de la confirmarea comenzii",          // termenul de execuție, ex: "7–10 zile lucrătoare de la confirmarea comenzii"
  livrareCost: "gratuită",     // ex: "gratuită" sau "conform tarifelor Nova Poshta"
  livrareTermen: "1–3 zile lucrătoare",   // cât durează livrarea, ex: "1–3 zile lucrătoare de la expediere"
  garantie: "12 luni",        // garanție pentru defecte, ex: "12 luni" (lasă gol = termenul legal)
  plata: "Numerar la livrare, MIA sau transfer bancar",           // text scurt la secțiunea Prețuri, ex: "Numerar la livrare, MIA sau transfer bancar"

  // --- CONTACT / REȚELE (apar în secțiunea „Contact”) ---
  whatsapp: "",    // doar cifre, cu prefix: "37360000000"
  viber: "",       // doar cifre, cu prefix: "37360000000"
  telegram: "",    // nume de utilizator, fără @
  instagram: "",   // nume de utilizator, fără @
  tiktok: "",      // nume de utilizator, fără @
  facebook: "",    // numele paginii

  // --- PLATA CU MIA (apare clientului după ce trimite comanda) ---
  miaTelefon: "",      // numărul legat de contul MIA, ex: "+373 60 000 000"
  miaIban: "",         // IBAN, ex: "MD00XX0000000000000000"
  miaBeneficiar: "",   // numele beneficiarului

  // --- DATE PERSONALE ---
  pastrareDate: "3 ani de la livrare",    // cât păstrezi datele comenzilor, ex: "3 ani de la livrare"

  galerie: []      // fotografii ale lucrărilor: ["foto/1.jpg", "foto/2.jpg"]
};
