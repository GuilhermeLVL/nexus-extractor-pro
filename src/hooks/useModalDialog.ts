import { useEffect, useRef, type MouseEvent } from 'react';

/**
 * Abre um <dialog> nativo como modal (`showModal`) só para usar o top layer do navegador — um
 * elemento no top layer fica acima de qualquer stacking context, sem precisar de z-index — e
 * assim acabar com a guerra de z-index entre overlays concorrentes (DESIGN.md, achado FIND-02).
 *
 * A decisão de QUANDO fechar continua 100% do app (Escape com prioridade entre sub-modais,
 * clique fora, botão X), não do navegador: o `cancel` nativo do Escape é suprimido aqui, então
 * o `useEffect` de Escape que cada modal já tinha continua sendo a única fonte de verdade.
 */
export function useModalDialog(isOpen: boolean) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) dialog.showModal();
    if (!isOpen && dialog.open) dialog.close();
  }, [isOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const suppressNativeEscapeClose = (e: Event) => e.preventDefault();
    dialog.addEventListener('cancel', suppressNativeEscapeClose);
    return () => dialog.removeEventListener('cancel', suppressNativeEscapeClose);
  }, []);

  /**
   * `<dialog>` nao tem um elemento de backdrop clicavel separado do jeito que a `<div fixed inset-0>`
   * antiga tinha — o clique no `::backdrop` chega com `target` sendo o proprio `<dialog>`, mesmo
   * quando ele esta encolhido ao tamanho do conteudo. Por isso o teste e por retangulo, nao por
   * `e.target === e.currentTarget`.
   */
  const onBackdropClick = (onClose: () => void) => (e: MouseEvent<HTMLDialogElement>) => {
    const rect = dialogRef.current?.getBoundingClientRect();
    if (!rect) return;
    const insideDialog = e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;
    if (!insideDialog) onClose();
  };

  return { dialogRef, onBackdropClick };
}
