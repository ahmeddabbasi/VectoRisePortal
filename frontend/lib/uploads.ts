export const DOCUMENT_ACCEPT = ".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp,application/pdf,application/msword,image/jpeg,image/png,image/webp";
export const DOCUMENT_PATTERN = /\.(pdf|doc|docx|jpg|jpeg|png|webp)$/i;
export const DOCUMENT_HINT = "PDF, DOC, DOCX, JPG, or PNG";

export function documentError(name: string) {
  return `${name} must be a PDF, DOC, DOCX, JPG, or PNG`;
}
