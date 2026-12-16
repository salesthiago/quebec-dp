/** A Vercel aceita corpo de até 4,5 MB; em Base64, isso dá uns 3 MB de arquivo. */
export const MAX_ARQUIVO = 3 * 1024 * 1024;

/** Foto maior que isto é reduzida antes do envio. */
const REDUZIR_ACIMA = 1024 * 1024;
const LADO_MAXIMO = 2200;

export function extensao(nome: string): string {
  const ponto = nome.lastIndexOf('.');
  return ponto > 0 ? nome.slice(ponto + 1).toLowerCase() : '';
}

/**
 * Reduz fotos grandes (celular) para JPG, se o tipo de documento aceitar JPG.
 * Devolve o original quando não precisa, não dá ou não compensa.
 */
export async function prepararArquivo(arquivo: File, extensoes: string[]): Promise<File> {
  const ehImagem = ['jpg', 'jpeg', 'png'].includes(extensao(arquivo.name));
  if (!ehImagem || arquivo.size <= REDUZIR_ACIMA || !extensoes.includes('jpg')) return arquivo;

  try {
    const imagem = await createImageBitmap(arquivo);
    const escala = Math.min(1, LADO_MAXIMO / Math.max(imagem.width, imagem.height));
    const tela = document.createElement('canvas');
    tela.width = Math.round(imagem.width * escala);
    tela.height = Math.round(imagem.height * escala);
    const ctx = tela.getContext('2d');
    if (!ctx) return arquivo;
    // PNG com transparência ficaria com fundo preto no JPG
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, tela.width, tela.height);
    ctx.drawImage(imagem, 0, 0, tela.width, tela.height);
    imagem.close();

    const blob = await new Promise<Blob | null>((ok) => tela.toBlob(ok, 'image/jpeg', 0.85));
    if (!blob || blob.size >= arquivo.size) return arquivo;
    return new File([blob], arquivo.name.replace(/\.[^.]+$/, '.jpg'), { type: 'image/jpeg' });
  } catch {
    return arquivo;
  }
}

/** Conteúdo em Base64, sem o prefixo data:. */
export function lerBase64(arquivo: File): Promise<string> {
  return new Promise((ok, falha) => {
    const leitor = new FileReader();
    leitor.onload = () => ok(String(leitor.result).split(',')[1] ?? '');
    leitor.onerror = () => falha(leitor.error);
    leitor.readAsDataURL(arquivo);
  });
}
