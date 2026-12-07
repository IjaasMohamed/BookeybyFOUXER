const name = "FOUXER";
const product = "Bookey";
const tagline = "by " + name;
const phone = "+94 78 148 9659";
const number = phone.replaceAll(" ", "");
const email = "ijaasfouzer@gmail.com";

export const company = {
  name, product, tagline, phone, email,
  brandName: product + " " + tagline,
  tel: "tel:" + number,
  mailto: "mailto:" + email,
  whatsapp: "https://wa.me/" + number.slice(1),
  website: "https://fouzer.vercel.app/",
} as const;

export function whatsappLink(message?: string) {
  return message ? company.whatsapp + "?text=" + encodeURIComponent(message) : company.whatsapp;
}

export const companyDescription = company.brandName + ". Discover demo futsal courts and gaming lounges in Sri Lanka. Contact " +
  company.name + " at " + company.phone + " or " + company.email + ". WhatsApp " + company.whatsapp + ". Website " + company.website;
