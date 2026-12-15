// Saca el texto de los archivos en el propio móvil/ordenador, para que la IA trabaje rápido.
// Si un PDF es escaneado (sin texto), se devuelve vacío y el servidor envía el PDF entero a la IA.
export async function extraerTexto(file) {
  const tipo = file.type || ''
  const nombre = (file.name || '').toLowerCase()
  try {
    if (tipo.includes('pdf') || nombre.endsWith('.pdf')) {
      const pdfjs = await import('pdfjs-dist')
      const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
      pdfjs.GlobalWorkerOptions.workerSrc = worker
      const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise
      let texto = ''
      for (let i = 1; i <= pdf.numPages; i++) {
        const pagina = await pdf.getPage(i)
        const c = await pagina.getTextContent()
        texto += `\n[Página ${i}]\n` + c.items.map((x) => x.str).join(' ')
      }
      // Menos de ~40 caracteres por página: probablemente escaneado
      return texto.replace(/\[Página \d+\]/g, '').trim().length > pdf.numPages * 40 ? texto.trim() : ''
    }
    if (nombre.endsWith('.docx')) {
      const mammoth = (await import('mammoth/mammoth.browser.js')).default
      const r = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })
      return r.value
    }
    if (tipo.startsWith('text/') || /\.(txt|md|csv)$/.test(nombre)) return await file.text()
  } catch (e) {
    console.warn('No se pudo extraer texto', e)
  }
  return ''
}

export const ACEPTADOS = '.pdf,.docx,.txt,.md,.csv,image/png,image/jpeg,image/webp,video/mp4,video/quicktime,video/webm'
