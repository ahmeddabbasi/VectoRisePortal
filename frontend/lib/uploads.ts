export const DOCUMENT_ACCEPT = ".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp,application/pdf,application/msword,image/jpeg,image/png,image/webp";
export const DOCUMENT_PATTERN = /\.(pdf|doc|docx|jpg|jpeg|png|webp)$/i;
export const DOCUMENT_HINT = "PDF, DOC, DOCX, JPG, or PNG";

export function documentError(name: string) {
  return `${name} must be a PDF, DOC, DOCX, JPG, or PNG`;
}

export const CHAT_ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.jpg,.jpeg,.png";
export const CHAT_PATTERN = /\.(pdf|doc|docx|xls|xlsx|ppt|pptx|txt|csv|jpg|jpeg|png)$/i;
export const CHAT_HINT = "PDF, Word, Excel, PowerPoint, text, CSV, JPG, or PNG";

export function chatFileError(name: string) {
  return `${name} must be a ${CHAT_HINT} file`;
}
