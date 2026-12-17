/**
 * ========================================================
 * EDITOR DE PDF - APLICAÇÃO PRINCIPAL (app.js)
 * Versão Aprimorada:
 * - Renderização High-DPI / Retina super nítida no Zoom
 * - Inserção, movimentação e redimensionamento de imagens
 * - Edição em tempo real de tamanho, cor, fonte e conteúdo de textos
 * - Caixas delimitadoras com alças interativas de redimensionamento
 * - Manipulação de páginas, mesclar, dividir e exportar em alta resolução
 * ========================================================
 */

// Configuração do Worker do PDF.js (local, sem depender de internet/CDN)
if (window.pdfjsLib) {
  try {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
  } catch (e) {
    console.warn('Worker PDF.js não pôde ser configurado:', e);
  }
}

class PDFEditorApp {
  constructor() {
    // Estado da Aplicação
    this.state = {
      documents: [],           // Lista de múltiplos PDFs carregados
      activeDocId: null,       // ID do PDF ativo na tela
      pdfBytes: null,
      pdfDoc: null,            // Objeto PDFDocument do PDF.js
      pdfLibDoc: null,         // Objeto PDFDocument do pdf-lib
      fileName: 'documento.pdf',
      fileSize: 0,
      currentPage: 1,
      totalPages: 0,
      zoom: 1.0,
      pageWidth: 595.28,       // Largura base em pontos PDF
      pageHeight: 841.89,      // Altura base em pontos PDF

      // Ferramentas
      activeTool: 'select',    // select | text | draw | shapes | highlight | image | eraser
      shapeType: 'rect',       // rect | circle | line | arrow

      // Configurações padrão de ferramentas
      toolSettings: {
        color: '#ff0000',
        fontSize: 18,
        fontFamily: 'Helvetica',
        bold: false,
        italic: false,
        penSize: 3,
        opacity: 1.0,
        shapeStrokeWidth: 2,
        shapeStrokeColor: '#ff0000',
        shapeFillColor: '#ffffff',
        shapeFillEnabled: false,
        highlightColor: '#ffff00',
        highlightOpacity: 0.4,
        eraserSize: 20
      },

      // Anotações
      annotations: [],
      selectedAnnotationId: null,

      // Histórico
      undoStack: [],
      redoStack: [],

      // Estados de interação no canvas
      isDrawing: false,
      drawPoints: [],
      dragStartX: 0,
      dragStartY: 0,
      isDraggingAnnotation: false,
      isResizing: false,
      activeResizeHandle: null, // 'nw' | 'ne' | 'se' | 'sw'
      initialResizeBounds: null,
      contextMenuPage: null,
      editingAnnotationId: null,

      // Lista para mesclar arquivos
      mergeFiles: []
    };

    // Cache de imagens carregadas
    this.imageCache = new Map();

    // Tarefa de renderização ativa do PDF.js (para cancelamento limpo)
    this.currentRenderTask = null;

    // Referências DOM
    this.dom = {};

    // Inicializar
    document.addEventListener('DOMContentLoaded', () => this.init());
  }

  /* ========================================================
     1. INICIALIZAÇÃO
     ======================================================== */
  init() {
    this.cacheDomElements();
    this.bindEvents();
    this.initTheme();
    this.updateToolUI();

    this.showToast('Coruja PDF pronto para uso!', 'info');
  }

  cacheDomElements() {
    this.dom = {
      // Overlays
      dropOverlay: document.getElementById('dropOverlay'),
      loadingOverlay: document.getElementById('loadingOverlay'),
      loadingMessage: document.getElementById('loadingMessage'),
      loadingProgress: document.getElementById('loadingProgress'),
      toastContainer: document.getElementById('toastContainer'),

      // Top bar
      fileName: document.getElementById('fileName'),
      themeToggle: document.getElementById('themeToggle'),
      themeIcon: document.getElementById('themeIcon'),

      // Toolbar
      toolbar: document.querySelector('.toolbar'),
      zoomLevel: document.getElementById('zoomLevel'),
      colorPicker: document.getElementById('colorPicker'),
      sizeSlider: document.getElementById('sizeSlider'),
      sizeValue: document.getElementById('sizeValue'),
      opacitySlider: document.getElementById('opacitySlider'),
      opacityValue: document.getElementById('opacityValue'),
      undoBtn: document.querySelector('[data-action="undo"]'),
      redoBtn: document.querySelector('[data-action="redo"]'),

      // Sidebars & Content
      leftSidebar: document.getElementById('leftSidebar'),
      rightSidebar: document.getElementById('rightSidebar'),
      leftSidebarTab: document.getElementById('leftSidebarTab'),
      rightSidebarTab: document.getElementById('rightSidebarTab'),
      thumbnailContainer: document.getElementById('thumbnailContainer'),
      canvasArea: document.getElementById('canvasArea'),
      emptyState: document.getElementById('emptyState'),
      pdfViewport: document.getElementById('pdfViewport'),
      pageContainer: document.getElementById('pageContainer'),
      pdfCanvas: document.getElementById('pdfCanvas'),
      annotationCanvas: document.getElementById('annotationCanvas'),
      textInputOverlay: document.getElementById('textInputOverlay'),

      // Navegação
      pageNavigation: document.getElementById('pageNavigation'),
      pageInput: document.getElementById('pageInput'),
      totalPages: document.getElementById('totalPages'),

      // Propriedades (Sidebar direita)
      currentToolName: document.getElementById('currentToolName'),
      textProperties: document.getElementById('textProperties'),
      imageProperties: document.getElementById('imageProperties'),
      drawProperties: document.getElementById('drawProperties'),
      shapeProperties: document.getElementById('shapeProperties'),
      highlightProperties: document.getElementById('highlightProperties'),
      eraserProperties: document.getElementById('eraserProperties'),
      annotationsList: document.getElementById('annotationsList'),
      annotationCount: document.getElementById('annotationCount'),

      // Inputs de propriedades - Texto
      fontFamily: document.getElementById('fontFamily'),
      fontSize: document.getElementById('fontSize'),
      textFontSizeSlider: document.getElementById('textFontSizeSlider'),
      textFontSizeSliderVal: document.getElementById('textFontSizeSliderVal'),
      btnFontSizeDec: document.getElementById('btnFontSizeDec'),
      btnFontSizeInc: document.getElementById('btnFontSizeInc'),
      fontColor: document.getElementById('fontColor'),
      btnBold: document.getElementById('btnBold'),
      btnItalic: document.getElementById('btnItalic'),
      btnEditSelectedText: document.getElementById('btnEditSelectedText'),
      btnDeleteSelectedText: document.getElementById('btnDeleteSelectedText'),

      // Inputs de propriedades - Imagem
      imageWidthInput: document.getElementById('imageWidthInput'),
      imageHeightInput: document.getElementById('imageHeightInput'),
      btnImgScaleDown: document.getElementById('btnImgScaleDown'),
      btnImgScaleUp: document.getElementById('btnImgScaleUp'),
      btnDeleteSelectedImage: document.getElementById('btnDeleteSelectedImage'),
      imgRemoveBg: document.getElementById('imgRemoveBg'),
      imgBgToleranceRow: document.getElementById('imgBgToleranceRow'),
      imgBgTolerance: document.getElementById('imgBgTolerance'),
      imgBgToleranceVal: document.getElementById('imgBgToleranceVal'),
      imgEnhanceInkRow: document.getElementById('imgEnhanceInkRow'),
      imgEnhanceInk: document.getElementById('imgEnhanceInk'),
      imgOpacity: document.getElementById('imgOpacity'),
      imgOpacityVal: document.getElementById('imgOpacityVal'),

      // Inputs de propriedades - Desenho
      penSize: document.getElementById('penSize'),
      penSizeValue: document.getElementById('penSizeValue'),
      penColor: document.getElementById('penColor'),

      // Inputs de propriedades - Formas
      shapeStrokeWidth: document.getElementById('shapeStrokeWidth'),
      shapeStrokeValue: document.getElementById('shapeStrokeValue'),
      shapeStrokeColor: document.getElementById('shapeStrokeColor'),
      shapeFillColor: document.getElementById('shapeFillColor'),
      shapeFillEnabled: document.getElementById('shapeFillEnabled'),

      // Inputs de propriedades - Destaque
      highlightColor: document.getElementById('highlightColor'),
      highlightOpacity: document.getElementById('highlightOpacity'),
      highlightOpacityValue: document.getElementById('highlightOpacityValue'),

      // Inputs de propriedades - Borracha
      eraserSize: document.getElementById('eraserSize'),
      eraserSizeValue: document.getElementById('eraserSizeValue'),

      // Status bar
      statusFileName: document.getElementById('statusFileName'),
      statusCurrentPage: document.getElementById('statusCurrentPage'),
      statusTotalPages: document.getElementById('statusTotalPages'),
      statusZoom: document.getElementById('statusZoom'),
      statusFileSize: document.getElementById('statusFileSize'),

      // Menu de Contexto
      contextMenu: document.getElementById('contextMenu'),

      // Modais
      mergeModal: document.getElementById('mergeModal'),
      mergeDropZone: document.getElementById('mergeDropZone'),
      mergeFileInput: document.getElementById('mergeFileInput'),
      mergeFileList: document.getElementById('mergeFileList'),
      mergeConfirmBtn: document.getElementById('mergeConfirmBtn'),

      splitModal: document.getElementById('splitModal'),
      splitPageRange: document.getElementById('splitPageRange'),
      splitTotalPages: document.getElementById('splitTotalPages'),
      splitFixedGroup: document.getElementById('splitFixedGroup'),
      splitCustomGroup: document.getElementById('splitCustomGroup'),
      splitSingleGroup: document.getElementById('splitSingleGroup'),
      splitChunkSize: document.getElementById('splitChunkSize'),
      splitFixedRange: document.getElementById('splitFixedRange'),
      splitCustomRanges: document.getElementById('splitCustomRanges'),
      splitPreviewBox: document.getElementById('splitPreviewBox'),
      splitPreviewContent: document.getElementById('splitPreviewContent'),
      splitConfirmBtn: document.getElementById('splitConfirmBtn'),

      // Abas de múltiplos documentos
      docTabsBar: document.getElementById('docTabsBar'),
      docTabsList: document.getElementById('docTabsList'),

      saveModal: document.getElementById('saveModal'),
      saveScopeGroup: document.getElementById('saveScopeGroup'),
      saveDocsCount: document.getElementById('saveDocsCount'),
      saveCurrentDocName: document.getElementById('saveCurrentDocName'),
      saveFileNameGroup: document.getElementById('saveFileNameGroup'),
      saveFileName: document.getElementById('saveFileName'),
      saveFlattenAnnotations: document.getElementById('saveFlattenAnnotations'),
      saveConfirmBtn: document.getElementById('saveConfirmBtn'),

      deletePageModal: document.getElementById('deletePageModal'),
      deletePageNumber: document.getElementById('deletePageNumber'),

      // Hidden Inputs
      fileInput: document.getElementById('fileInput'),
      imageInput: document.getElementById('imageInput')
    };

    this.ctx = this.dom.pdfCanvas.getContext('2d');
    this.annotCtx = this.dom.annotationCanvas.getContext('2d');
  }

  /* ========================================================
     2. EVENT LISTENERS
     ======================================================== */
  bindEvents() {
    // Tema
    this.dom.themeToggle.addEventListener('click', () => this.toggleTheme());

    // Fechar dropdowns ao clicar fora
    document.addEventListener('click', (e) => {
      if (!e.target.closest('[data-has-dropdown]') && !e.target.closest('.toolbar__dropdown')) {
        this.closeAllDropdowns();
      }
      if (!e.target.closest('.context-menu') && !e.target.closest('.thumbnail')) {
        this.hideContextMenu();
      }
    });

    // Clique na Toolbar
    this.dom.toolbar.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;

      const action = btn.dataset.action;
      const tool = btn.dataset.tool;

      if (action) {
        this.handleAction(action, btn);
      } else if (tool) {
        this.selectTool(tool, btn);
      }
    });

    // Controles globais da Toolbar (afetam ferramenta ativa OU anotação selecionada)
    this.dom.colorPicker.addEventListener('input', (e) => {
      const val = e.target.value;
      this.state.toolSettings.color = val;
      this.state.toolSettings.penColor = val;
      this.state.toolSettings.shapeStrokeColor = val;

      const selected = this.getSelectedAnnotation();
      if (selected) {
        if (selected.type === 'text') selected.color = val;
        else if (selected.type === 'draw') selected.color = val;
        else if (['rect', 'circle', 'line', 'arrow'].includes(selected.type)) selected.strokeColor = val;
        else if (selected.type === 'highlight') selected.color = val;
        this.renderAnnotations();
      }
      this.syncPropertiesPanelWithSelected();
    });

    this.dom.sizeSlider.addEventListener('input', (e) => {
      const val = parseInt(e.target.value);
      this.dom.sizeValue.textContent = val;
      this.state.toolSettings.fontSize = val;
      this.state.toolSettings.penSize = Math.max(1, Math.min(20, Math.round(val / 3)));

      const selected = this.getSelectedAnnotation();
      if (selected) {
        if (selected.type === 'text') {
          selected.fontSize = val;
          this.renderAnnotations();
        } else if (selected.type === 'draw') {
          selected.penSize = Math.max(1, Math.min(20, Math.round(val / 3)));
          this.renderAnnotations();
        }
      }
      this.syncPropertiesPanelWithSelected();
    });

    this.dom.opacitySlider.addEventListener('input', (e) => {
      const val = parseInt(e.target.value);
      this.dom.opacityValue.textContent = `${val}%`;
      this.state.toolSettings.opacity = val / 100;

      const selected = this.getSelectedAnnotation();
      if (selected) {
        selected.opacity = val / 100;
        this.renderAnnotations();
      }
    });

    // Propriedades na Sidebar Direita
    this.bindPropertyEvents();

    // Navegação de Páginas
    this.dom.pageInput.addEventListener('change', (e) => {
      const p = parseInt(e.target.value);
      if (!isNaN(p)) this.goToPage(p);
    });

    document.querySelectorAll('[data-action="prevPage"]').forEach((btn) => {
      btn.addEventListener('click', () => this.prevPage());
    });
    document.querySelectorAll('[data-action="nextPage"]').forEach((btn) => {
      btn.addEventListener('click', () => this.nextPage());
    });

    // Botões de Abrir fora da Toolbar (Empty State e Barra de Abas)
    document.querySelectorAll('.empty-state__btn, .doc-tabs-add').forEach((btn) => {
      btn.addEventListener('click', () => this.dom.fileInput.click());
    });

    // Seleção de Arquivo(s) PDF
    this.dom.fileInput.addEventListener('change', (e) => {
      const files = Array.from(e.target.files || []);
      if (files.length > 0) this.openFiles(files);
      e.target.value = '';
    });

    // Seleção de Imagem para anotação
    this.dom.imageInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (file) this.handleImageUpload(file);
      e.target.value = '';
    });

    // Zoom com Ctrl + Roda do Mouse
    this.dom.canvasArea.addEventListener('wheel', (e) => {
      if (e.ctrlKey) {
        e.preventDefault();
        if (e.deltaY < 0) this.zoomIn();
        else this.zoomOut();
      }
    }, { passive: false });

    // Sidebars Toggles
    document.querySelectorAll('[data-action="toggleLeftSidebar"]').forEach((btn) => {
      btn.addEventListener('click', () => this.toggleLeftSidebar());
    });
    document.querySelectorAll('[data-action="toggleRightSidebar"]').forEach((btn) => {
      btn.addEventListener('click', () => this.toggleRightSidebar());
    });

    // Canvas Mouse & Touch Events
    this.bindCanvasEvents();

    // Drag & Drop de Arquivos na Janela
    this.bindDragAndDropEvents();

    // Modais e Botões de Fechar
    document.querySelectorAll('[data-action="closeModal"]').forEach((btn) => {
      btn.addEventListener('click', () => this.closeAllModals());
    });

    this.bindModalEvents();
    this.bindKeyboardShortcuts();
    this.bindContextMenuEvents();
  }

  bindPropertyEvents() {
    // --- TEXT PROPERTIES ---
    const updateSelectedText = () => {
      const selected = this.getSelectedAnnotation();
      if (selected && selected.type === 'text') {
        selected.fontFamily = this.dom.fontFamily.value;
        selected.fontSize = parseInt(this.dom.fontSize.value) || 16;
        selected.color = this.dom.fontColor.value;
        selected.bold = this.state.toolSettings.bold;
        selected.italic = this.state.toolSettings.italic;
        this.renderAnnotations();
      }
    };

    this.dom.fontFamily.addEventListener('change', (e) => {
      this.state.toolSettings.fontFamily = e.target.value;
      updateSelectedText();
    });

    const setFontSize = (newSize) => {
      const val = Math.max(6, Math.min(144, newSize));
      this.state.toolSettings.fontSize = val;
      this.dom.fontSize.value = val;
      if (this.dom.textFontSizeSlider) this.dom.textFontSizeSlider.value = Math.min(96, Math.max(8, val));
      if (this.dom.textFontSizeSliderVal) this.dom.textFontSizeSliderVal.textContent = `${val}px`;
      this.dom.sizeSlider.value = Math.min(72, val);
      this.dom.sizeValue.textContent = val;
      updateSelectedText();
    };

    this.dom.fontSize.addEventListener('input', (e) => {
      setFontSize(parseInt(e.target.value) || 16);
    });

    if (this.dom.btnFontSizeDec) {
      this.dom.btnFontSizeDec.addEventListener('click', () => {
        const cur = parseInt(this.dom.fontSize.value) || 16;
        setFontSize(cur - 2);
      });
    }

    if (this.dom.btnFontSizeInc) {
      this.dom.btnFontSizeInc.addEventListener('click', () => {
        const cur = parseInt(this.dom.fontSize.value) || 16;
        setFontSize(cur + 2);
      });
    }

    if (this.dom.textFontSizeSlider) {
      this.dom.textFontSizeSlider.addEventListener('input', (e) => {
        setFontSize(parseInt(e.target.value));
      });
    }

    this.dom.fontColor.addEventListener('input', (e) => {
      this.state.toolSettings.color = e.target.value;
      this.dom.colorPicker.value = e.target.value;
      updateSelectedText();
    });

    this.dom.btnBold.addEventListener('click', () => {
      this.state.toolSettings.bold = !this.state.toolSettings.bold;
      this.dom.btnBold.dataset.active = this.state.toolSettings.bold;
      updateSelectedText();
    });

    this.dom.btnItalic.addEventListener('click', () => {
      this.state.toolSettings.italic = !this.state.toolSettings.italic;
      this.dom.btnItalic.dataset.active = this.state.toolSettings.italic;
      updateSelectedText();
    });

    if (this.dom.btnEditSelectedText) {
      this.dom.btnEditSelectedText.addEventListener('click', () => {
        const selected = this.getSelectedAnnotation();
        if (selected && selected.type === 'text') {
          this.startEditingText(selected);
        }
      });
    }

    if (this.dom.btnDeleteSelectedText) {
      this.dom.btnDeleteSelectedText.addEventListener('click', () => {
        const selected = this.getSelectedAnnotation();
        if (selected) this.deleteAnnotation(selected.id);
      });
    }

    // --- IMAGE PROPERTIES ---
    if (this.dom.imageWidthInput) {
      this.dom.imageWidthInput.addEventListener('change', (e) => {
        const selected = this.getSelectedAnnotation();
        if (selected && selected.type === 'image') {
          const w = Math.max(20, parseInt(e.target.value) || 100);
          const ratio = selected.width / selected.height;
          selected.width = w;
          selected.height = Math.round(w / ratio);
          if (this.dom.imageHeightInput) this.dom.imageHeightInput.value = selected.height;
          this.renderAnnotations();
        }
      });
    }

    if (this.dom.imageHeightInput) {
      this.dom.imageHeightInput.addEventListener('change', (e) => {
        const selected = this.getSelectedAnnotation();
        if (selected && selected.type === 'image') {
          const h = Math.max(20, parseInt(e.target.value) || 100);
          const ratio = selected.width / selected.height;
          selected.height = h;
          selected.width = Math.round(h * ratio);
          if (this.dom.imageWidthInput) this.dom.imageWidthInput.value = selected.width;
          this.renderAnnotations();
        }
      });
    }

    if (this.dom.btnImgScaleDown) {
      this.dom.btnImgScaleDown.addEventListener('click', () => {
        const selected = this.getSelectedAnnotation();
        if (selected && selected.type === 'image') {
          selected.width = Math.max(20, Math.round(selected.width * 0.85));
          selected.height = Math.max(20, Math.round(selected.height * 0.85));
          this.syncPropertiesPanelWithSelected();
          this.renderAnnotations();
        }
      });
    }

    if (this.dom.btnImgScaleUp) {
      this.dom.btnImgScaleUp.addEventListener('click', () => {
        const selected = this.getSelectedAnnotation();
        if (selected && selected.type === 'image') {
          selected.width = Math.min(2000, Math.round(selected.width * 1.15));
          selected.height = Math.min(2000, Math.round(selected.height * 1.15));
          this.syncPropertiesPanelWithSelected();
          this.renderAnnotations();
        }
      });
    }

    if (this.dom.btnDeleteSelectedImage) {
      this.dom.btnDeleteSelectedImage.addEventListener('click', () => {
        const selected = this.getSelectedAnnotation();
        if (selected) this.deleteAnnotation(selected.id);
      });
    }

    // --- IMAGE PROPERTIES: REMOVER FUNDO & OPACIDADE ---
    const updateSelectedImageBg = async () => {
      const selected = this.getSelectedAnnotation();
      if (selected && selected.type === 'image') {
        const removeBg = this.dom.imgRemoveBg.checked;
        selected.removeBg = removeBg;
        selected.bgTolerance = parseInt(this.dom.imgBgTolerance.value) || 25;
        selected.enhanceInk = this.dom.imgEnhanceInk.checked;

        if (this.dom.imgBgToleranceRow) this.dom.imgBgToleranceRow.style.display = removeBg ? 'flex' : 'none';
        if (this.dom.imgEnhanceInkRow) this.dom.imgEnhanceInkRow.style.display = removeBg ? 'flex' : 'none';

        if (removeBg) {
          this.showLoading('Removendo fundo e integrando ao PDF...');
          try {
            const sourceUrl = selected.originalDataUrl || selected.dataUrl;
            const processed = await this.processImageTransparency(
              sourceUrl,
              selected.bgTolerance,
              selected.enhanceInk
            );
            selected.processedDataUrl = processed;
            selected.dataUrl = processed;
          } catch (err) {
            console.error('Erro ao remover fundo:', err);
          } finally {
            this.hideLoading();
          }
        } else {
          // Restaurar imagem original com fundo
          if (selected.originalDataUrl) {
            selected.dataUrl = selected.originalDataUrl;
            selected.processedDataUrl = null;
          }
        }
        this.renderAnnotations();
      }
    };

    if (this.dom.imgRemoveBg) {
      this.dom.imgRemoveBg.addEventListener('change', () => {
        updateSelectedImageBg();
      });
    }

    if (this.dom.imgBgTolerance) {
      this.dom.imgBgTolerance.addEventListener('input', (e) => {
        const val = parseInt(e.target.value);
        if (this.dom.imgBgToleranceVal) this.dom.imgBgToleranceVal.textContent = `${val}%`;
      });
      this.dom.imgBgTolerance.addEventListener('change', () => {
        updateSelectedImageBg();
      });
    }

    if (this.dom.imgEnhanceInk) {
      this.dom.imgEnhanceInk.addEventListener('change', () => {
        updateSelectedImageBg();
      });
    }

    if (this.dom.imgOpacity) {
      this.dom.imgOpacity.addEventListener('input', (e) => {
        const val = parseInt(e.target.value);
        if (this.dom.imgOpacityVal) this.dom.imgOpacityVal.textContent = `${val}%`;
        const selected = this.getSelectedAnnotation();
        if (selected && selected.type === 'image') {
          selected.opacity = val / 100;
          this.renderAnnotations();
        }
      });
    }

    // --- DRAW PROPERTIES ---
    this.dom.penSize.addEventListener('input', (e) => {
      const val = parseInt(e.target.value);
      this.state.toolSettings.penSize = val;
      this.dom.penSizeValue.textContent = `${val}px`;
      const selected = this.getSelectedAnnotation();
      if (selected && selected.type === 'draw') {
        selected.penSize = val;
        this.renderAnnotations();
      }
    });

    this.dom.penColor.addEventListener('input', (e) => {
      this.state.toolSettings.color = e.target.value;
      this.dom.colorPicker.value = e.target.value;
      const selected = this.getSelectedAnnotation();
      if (selected && selected.type === 'draw') {
        selected.color = e.target.value;
        this.renderAnnotations();
      }
    });

    // --- SHAPE PROPERTIES ---
    this.dom.shapeStrokeWidth.addEventListener('input', (e) => {
      const val = parseInt(e.target.value);
      this.state.toolSettings.shapeStrokeWidth = val;
      this.dom.shapeStrokeValue.textContent = `${val}px`;
      const selected = this.getSelectedAnnotation();
      if (selected && ['rect', 'circle', 'line', 'arrow'].includes(selected.type)) {
        selected.strokeWidth = val;
        this.renderAnnotations();
      }
    });

    this.dom.shapeStrokeColor.addEventListener('input', (e) => {
      this.state.toolSettings.shapeStrokeColor = e.target.value;
      const selected = this.getSelectedAnnotation();
      if (selected && ['rect', 'circle', 'line', 'arrow'].includes(selected.type)) {
        selected.strokeColor = e.target.value;
        this.renderAnnotations();
      }
    });

    this.dom.shapeFillColor.addEventListener('input', (e) => {
      this.state.toolSettings.shapeFillColor = e.target.value;
      const selected = this.getSelectedAnnotation();
      if (selected && ['rect', 'circle'].includes(selected.type)) {
        selected.fillColor = e.target.value;
        this.renderAnnotations();
      }
    });

    this.dom.shapeFillEnabled.addEventListener('change', (e) => {
      this.state.toolSettings.shapeFillEnabled = e.target.checked;
      const selected = this.getSelectedAnnotation();
      if (selected && ['rect', 'circle'].includes(selected.type)) {
        selected.fillEnabled = e.target.checked;
        this.renderAnnotations();
      }
    });

    // --- HIGHLIGHT PROPERTIES ---
    this.dom.highlightColor.addEventListener('input', (e) => {
      this.state.toolSettings.highlightColor = e.target.value;
      const selected = this.getSelectedAnnotation();
      if (selected && selected.type === 'highlight') {
        selected.color = e.target.value;
        this.renderAnnotations();
      }
    });

    this.dom.highlightOpacity.addEventListener('input', (e) => {
      const val = parseInt(e.target.value);
      this.state.toolSettings.highlightOpacity = val / 100;
      this.dom.highlightOpacityValue.textContent = `${val}%`;
      const selected = this.getSelectedAnnotation();
      if (selected && selected.type === 'highlight') {
        selected.opacity = val / 100;
        this.renderAnnotations();
      }
    });

    // --- ERASER PROPERTIES ---
    this.dom.eraserSize.addEventListener('input', (e) => {
      const val = parseInt(e.target.value);
      this.state.toolSettings.eraserSize = val;
      this.dom.eraserSizeValue.textContent = `${val}px`;
    });
  }

  bindCanvasEvents() {
    const canvas = this.dom.annotationCanvas;

    canvas.addEventListener('mousedown', (e) => this.onCanvasMouseDown(e));
    window.addEventListener('mousemove', (e) => this.onCanvasMouseMove(e));
    window.addEventListener('mouseup', (e) => this.onCanvasMouseUp(e));

    // Duplo clique para editar texto diretamente
    canvas.addEventListener('dblclick', (e) => {
      const coords = this.getPDFCoordinates(e);
      const hit = this.hitTestAnnotation(coords.pdfX, coords.pdfY);
      if (hit && hit.type === 'text') {
        this.startEditingText(hit);
      }
    });

    // Text Input Overlay commit
    this.dom.textInputOverlay.addEventListener('blur', () => this.commitTextInput());
    this.dom.textInputOverlay.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.dom.textInputOverlay.style.display = 'none';
        this.dom.textInputOverlay.value = '';
        this.state.editingAnnotationId = null;
      } else if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.commitTextInput();
      }
    });
  }

  bindDragAndDropEvents() {
    let dragCounter = 0;

    window.addEventListener('dragenter', (e) => {
      e.preventDefault();
      dragCounter++;
      if (e.dataTransfer.types && e.dataTransfer.types.includes('Files')) {
        this.dom.dropOverlay.setAttribute('aria-hidden', 'false');
      }
    });

    window.addEventListener('dragleave', (e) => {
      e.preventDefault();
      dragCounter--;
      if (dragCounter <= 0) {
        dragCounter = 0;
        this.dom.dropOverlay.setAttribute('aria-hidden', 'true');
      }
    });

    window.addEventListener('dragover', (e) => e.preventDefault());

    window.addEventListener('drop', (e) => {
      e.preventDefault();
      dragCounter = 0;
      this.dom.dropOverlay.setAttribute('aria-hidden', 'true');

      const files = Array.from(e.dataTransfer.files || []);
      if (files.length > 0) {
        const pdfFiles = files.filter(
          (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
        );
        if (pdfFiles.length > 0) {
          this.openFiles(pdfFiles);
          return;
        }
        const file = files[0];
        if (file.type.startsWith('image/')) {
          if (this.state.pdfDoc) {
            this.handleImageUpload(file);
          } else {
            this.showToast('Abra um PDF primeiro antes de arrastar imagens.', 'warning');
          }
        } else {
          this.showToast('Por favor, selecione arquivos no formato PDF ou imagem.', 'warning');
        }
      }
    });
  }

  bindModalEvents() {
    this.dom.mergeDropZone.addEventListener('click', () => this.dom.mergeFileInput.click());

    this.dom.mergeFileInput.addEventListener('change', async (e) => {
      const files = Array.from(e.target.files);
      for (const file of files) {
        if (file.type === 'application/pdf' || file.name.endsWith('.pdf')) {
          const buffer = await file.arrayBuffer();
          this.state.mergeFiles.push({
            name: file.name,
            size: file.size,
            bytes: new Uint8Array(buffer)
          });
        }
      }
      this.renderMergeFileList();
      e.target.value = '';
    });

    this.dom.mergeConfirmBtn.addEventListener('click', () => this.confirmMerge());
    document.getElementById('splitConfirmBtn').addEventListener('click', () => this.confirmSplit());
    document.getElementById('saveConfirmBtn').addEventListener('click', () => this.confirmSave());
    document.getElementById('deletePageConfirmBtn').addEventListener('click', () => this.confirmDeletePage());

    // Eventos do Modal de Salvar (múltiplos PDFs)
    document.querySelectorAll('input[name="saveScope"]').forEach((radio) => {
      radio.addEventListener('change', () => this.updateSaveModalUI());
    });

    // Eventos do Modal de Dividir PDF
    document.querySelectorAll('input[name="splitMode"]').forEach((radio) => {
      radio.addEventListener('change', () => this.updateSplitModalUI());
    });

    document.querySelectorAll('.split-preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chunk = parseInt(btn.dataset.chunk) || 1;
        if (this.dom.splitChunkSize) this.dom.splitChunkSize.value = chunk;
        document.querySelectorAll('.split-preset-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.updateSplitPreview();
      });
    });

    if (this.dom.splitChunkSize) {
      this.dom.splitChunkSize.addEventListener('input', () => {
        const val = parseInt(this.dom.splitChunkSize.value);
        document.querySelectorAll('.split-preset-btn').forEach((b) => {
          b.classList.toggle('active', parseInt(b.dataset.chunk) === val);
        });
        this.updateSplitPreview();
      });
    }

    if (this.dom.splitFixedRange) {
      this.dom.splitFixedRange.addEventListener('input', () => this.updateSplitPreview());
    }
    if (this.dom.splitCustomRanges) {
      this.dom.splitCustomRanges.addEventListener('input', () => this.updateSplitPreview());
    }
    if (this.dom.splitPageRange) {
      this.dom.splitPageRange.addEventListener('input', () => this.updateSplitPreview());
    }
  }

  bindKeyboardShortcuts() {
    window.addEventListener('keydown', (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
        if (e.key === 'Escape') document.activeElement.blur();
        return;
      }

      if (e.ctrlKey || e.metaKey) {
        if (e.key === 'o' || e.key === 'O') {
          e.preventDefault();
          this.dom.fileInput.click();
        } else if (e.key === 's' || e.key === 'S') {
          e.preventDefault();
          this.openSaveModal();
        } else if (e.key === 'z' || e.key === 'Z') {
          e.preventDefault();
          if (e.shiftKey) this.redo();
          else this.undo();
        } else if (e.key === 'y' || e.key === 'Y') {
          e.preventDefault();
          this.redo();
        } else if (e.key === '+' || e.key === '=') {
          e.preventDefault();
          this.zoomIn();
        } else if (e.key === '-') {
          e.preventDefault();
          this.zoomOut();
        } else if (e.key === '0') {
          e.preventDefault();
          this.zoomFitPage();
        }
      } else {
        if (e.key === 'ArrowLeft') this.prevPage();
        else if (e.key === 'ArrowRight') this.nextPage();
        else if (e.key === 'Delete' || e.key === 'Backspace') {
          if (this.state.selectedAnnotationId) {
            this.deleteAnnotation(this.state.selectedAnnotationId);
          }
        } else if (e.key === 'v' || e.key === 'V') this.selectTool('select');
        else if (e.key === 't' || e.key === 'T') this.selectTool('text');
        else if (e.key === 'd' || e.key === 'D') this.selectTool('draw');
        else if (e.key === 'h' || e.key === 'H') this.selectTool('highlight');
        else if (e.key === 'e' || e.key === 'E') this.selectTool('eraser');
        else if (e.key === 'Escape') {
          this.closeAllModals();
          this.hideContextMenu();
        }
      }
    });
  }

  bindContextMenuEvents() {
    this.dom.contextMenu.addEventListener('click', (e) => {
      const item = e.target.closest('[data-action]');
      if (!item) return;

      const action = item.dataset.action;
      const page = this.state.contextMenuPage;
      this.hideContextMenu();

      if (!page) return;

      switch (action) {
        case 'ctxRotate90': this.rotatePage(page, 90); break;
        case 'ctxRotate180': this.rotatePage(page, 180); break;
        case 'ctxRotate270': this.rotatePage(page, 270); break;
        case 'ctxDuplicate': this.duplicatePage(page); break;
        case 'ctxExtract': this.extractSinglePage(page); break;
        case 'ctxDelete': this.promptDeletePage(page); break;
      }
    });
  }

  /* ========================================================
     3. TEMA (LIGHT / DARK)
     ======================================================== */
  initTheme() {
    const savedTheme = localStorage.getItem('pdf_editor_theme') || 'dark';
    document.documentElement.setAttribute('data-theme', savedTheme);
    this.updateThemeIcon(savedTheme);
  }

  toggleTheme() {
    const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', newTheme);
    localStorage.setItem('pdf_editor_theme', newTheme);
    this.updateThemeIcon(newTheme);
    this.showToast(`Tema ${newTheme === 'dark' ? 'escuro' : 'claro'} ativado`, 'info');
  }

  updateThemeIcon(theme) {
    if (theme === 'dark') {
      this.dom.themeIcon.className = 'fas fa-sun';
      this.dom.themeToggle.title = 'Alternar para tema claro';
    } else {
      this.dom.themeIcon.className = 'fas fa-moon';
      this.dom.themeToggle.title = 'Alternar para tema escuro';
    }
  }

  /* ========================================================
     4. CARREGAMENTO E GERENCIAMENTO DE MÚLTIPLOS PDFS
     ======================================================== */
  async openFile(file) {
    return this.openFiles([file]);
  }

  async openFiles(files) {
    const pdfFiles = Array.from(files || []).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );

    if (pdfFiles.length === 0) {
      this.showToast('Selecione pelo menos um arquivo no formato PDF.', 'warning');
      return;
    }

    try {
      this.saveCurrentStateToActiveDoc();
      let lastLoadedDoc = null;

      for (let i = 0; i < pdfFiles.length; i++) {
        const file = pdfFiles[i];
        const pct = Math.round(((i + 1) / pdfFiles.length) * 100);
        this.showLoading(`Carregando ${file.name} (${i + 1}/${pdfFiles.length})...`, pct);

        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        const doc = await this.createDocumentEntry(file.name, file.size, bytes);
        this.state.documents.push(doc);
        lastLoadedDoc = doc;
      }

      if (lastLoadedDoc) {
        await this.loadDocIntoActiveState(lastLoadedDoc);
      }

      if (pdfFiles.length === 1) {
        this.showToast(`Arquivo "${pdfFiles[0].name}" carregado com sucesso!`, 'success');
      } else {
        this.showToast(`${pdfFiles.length} arquivos PDF carregados com sucesso!`, 'success');
      }
    } catch (err) {
      console.error('Erro ao abrir PDF:', err);
      this.showToast('Erro ao abrir arquivo PDF: ' + err.message, 'error');
    } finally {
      this.hideLoading();
    }
  }

  async createDocumentEntry(fileName, fileSize, bytes) {
    const pdfLibDoc = await PDFLib.PDFDocument.load(bytes);
    const loadingTask = pdfjsLib.getDocument({ data: bytes.slice() });
    const pdfDoc = await loadingTask.promise;
    const totalPages = pdfLibDoc.getPageCount();

    return {
      id: 'doc_' + Date.now() + '_' + Math.floor(Math.random() * 10000),
      fileName: fileName,
      fileSize: fileSize || bytes.byteLength,
      pdfBytes: bytes,
      pdfDoc: pdfDoc,
      pdfLibDoc: pdfLibDoc,
      currentPage: 1,
      totalPages: totalPages,
      annotations: [],
      undoStack: [],
      redoStack: []
    };
  }

  saveCurrentStateToActiveDoc() {
    if (!this.state.activeDocId) return;
    const active = this.state.documents.find((d) => d.id === this.state.activeDocId);
    if (!active) return;

    active.pdfBytes = this.state.pdfBytes;
    active.pdfDoc = this.state.pdfDoc;
    active.pdfLibDoc = this.state.pdfLibDoc;
    active.fileName = this.state.fileName;
    active.fileSize = this.state.fileSize;
    active.currentPage = this.state.currentPage;
    active.totalPages = this.state.totalPages;
    active.annotations = this.state.annotations;
    active.undoStack = this.state.undoStack;
    active.redoStack = this.state.redoStack;
  }

  async loadDocIntoActiveState(doc) {
    if (this.dom.textInputOverlay && this.dom.textInputOverlay.style.display === 'block') {
      this.commitTextInput();
    }

    this.state.activeDocId = doc.id;
    this.state.pdfBytes = doc.pdfBytes;
    this.state.pdfDoc = doc.pdfDoc;
    this.state.pdfLibDoc = doc.pdfLibDoc;
    this.state.fileName = doc.fileName;
    this.state.fileSize = doc.fileSize;
    this.state.currentPage = doc.currentPage || 1;
    this.state.totalPages = doc.totalPages;
    this.state.annotations = doc.annotations || [];
    this.state.undoStack = doc.undoStack || [];
    this.state.redoStack = doc.redoStack || [];
    this.state.selectedAnnotationId = null;

    this.dom.pageInput.value = this.state.currentPage;
    this.dom.totalPages.textContent = this.state.totalPages;
    this.dom.splitTotalPages.textContent = this.state.totalPages;

    this.dom.emptyState.style.display = 'none';
    this.dom.pdfViewport.style.display = 'flex';
    this.dom.pageNavigation.style.display = 'flex';

    this.renderDocTabs();
    await this.renderPage(this.state.currentPage);
    await this.generateThumbnails();
    this.syncPropertiesPanelWithSelected();
    this.updateUndoRedoUI();
    this.updateStatusInfo();
  }

  async switchDocument(docId) {
    if (docId === this.state.activeDocId) return;
    this.saveCurrentStateToActiveDoc();
    const target = this.state.documents.find((d) => d.id === docId);
    if (target) {
      await this.loadDocIntoActiveState(target);
    }
  }

  async closeDocument(docId) {
    const idx = this.state.documents.findIndex((d) => d.id === docId);
    if (idx === -1) return;

    this.state.documents.splice(idx, 1);

    if (this.state.documents.length === 0) {
      this.state.activeDocId = null;
      this.state.pdfBytes = null;
      this.state.pdfDoc = null;
      this.state.pdfLibDoc = null;
      this.state.fileName = 'Nenhum arquivo';
      this.state.fileSize = 0;
      this.state.currentPage = 0;
      this.state.totalPages = 0;
      this.state.annotations = [];
      this.state.undoStack = [];
      this.state.redoStack = [];
      this.state.selectedAnnotationId = null;

      this.dom.thumbnailContainer.innerHTML = '';
      this.dom.emptyState.style.display = 'flex';
      this.dom.pdfViewport.style.display = 'none';
      this.dom.pageNavigation.style.display = 'none';
      this.renderDocTabs();
      this.updateAnnotationsListUI();
      this.updateUndoRedoUI();
      this.dom.fileName.textContent = 'Nenhum arquivo aberto';
      this.dom.statusFileName.textContent = 'Nenhum arquivo';
      this.dom.statusCurrentPage.textContent = '0';
      this.dom.statusTotalPages.textContent = '0';
      this.dom.statusFileSize.innerHTML = '<i class="fas fa-hdd"></i><span>—</span>';
      return;
    }

    if (this.state.activeDocId === docId) {
      const nextDoc = this.state.documents[Math.min(idx, this.state.documents.length - 1)];
      await this.loadDocIntoActiveState(nextDoc);
    } else {
      this.renderDocTabs();
    }
  }

  renderDocTabs() {
    if (!this.dom.docTabsBar || !this.dom.docTabsList) return;

    if (this.state.documents.length === 0) {
      this.dom.docTabsBar.style.display = 'none';
      this.dom.docTabsList.innerHTML = '';
      return;
    }

    this.dom.docTabsBar.style.display = 'flex';
    this.dom.docTabsList.innerHTML = '';

    this.state.documents.forEach((doc) => {
      const isActive = doc.id === this.state.activeDocId;
      const tab = document.createElement('div');
      tab.className = `doc-tab ${isActive ? 'doc-tab--active' : ''}`;
      tab.role = 'tab';
      tab.setAttribute('aria-selected', isActive ? 'true' : 'false');
      tab.title = `${doc.fileName} (${doc.totalPages} página${doc.totalPages === 1 ? '' : 's'})`;

      tab.innerHTML = `
        <i class="fas fa-file-pdf doc-tab__icon"></i>
        <span class="doc-tab__name">${doc.fileName}</span>
        <span class="doc-tab__badge">${doc.totalPages} pág</span>
        <button type="button" class="doc-tab__close" title="Fechar PDF">
          <i class="fas fa-times"></i>
        </button>
      `;

      tab.addEventListener('click', (e) => {
        if (e.target.closest('.doc-tab__close')) {
          e.stopPropagation();
          this.closeDocument(doc.id);
        } else {
          this.switchDocument(doc.id);
        }
      });

      this.dom.docTabsList.appendChild(tab);
    });
  }

  async loadPDFDocument() {
    this.state.pdfLibDoc = await PDFLib.PDFDocument.load(this.state.pdfBytes);
    this.state.totalPages = this.state.pdfLibDoc.getPageCount();

    const loadingTask = pdfjsLib.getDocument({ data: this.state.pdfBytes.slice() });
    this.state.pdfDoc = await loadingTask.promise;

    this.state.currentPage = 1;
    this.dom.pageInput.value = 1;
    this.dom.totalPages.textContent = this.state.totalPages;
    this.dom.splitTotalPages.textContent = this.state.totalPages;

    await this.renderPage(this.state.currentPage);
    await this.generateThumbnails();
    this.saveCurrentStateToActiveDoc();
    this.renderDocTabs();
  }

  async refreshPDF() {
    this.showLoading('Atualizando visualização...');
    try {
      this.state.pdfBytes = await this.state.pdfLibDoc.save();
      const loadingTask = pdfjsLib.getDocument({ data: this.state.pdfBytes.slice() });
      this.state.pdfDoc = await loadingTask.promise;
      this.state.totalPages = this.state.pdfLibDoc.getPageCount();

      if (this.state.currentPage > this.state.totalPages) {
        this.state.currentPage = Math.max(1, this.state.totalPages);
      }

      this.dom.pageInput.value = this.state.currentPage;
      this.dom.totalPages.textContent = this.state.totalPages;
      this.dom.splitTotalPages.textContent = this.state.totalPages;

      await this.renderPage(this.state.currentPage);
      await this.generateThumbnails();
      this.saveCurrentStateToActiveDoc();
      this.renderDocTabs();
      this.updateStatusInfo();
    } catch (err) {
      console.error('Erro ao atualizar PDF:', err);
      this.showToast('Erro ao atualizar visualização: ' + err.message, 'error');
    } finally {
      this.hideLoading();
    }
  }

  /* ========================================================
     5. RENDERIZAÇÃO DE ALTA NITIDEZ (HIGH-DPI / RETINA AWARE)
     ======================================================== */
  async renderPage(pageNum) {
    if (!this.state.pdfDoc || pageNum < 1 || pageNum > this.state.totalPages) return;

    // Cancela tarefa anterior se estiver em execução para evitar sobreposição ou erros
    if (this.currentRenderTask) {
      try {
        this.currentRenderTask.cancel();
      } catch (e) {}
      this.currentRenderTask = null;
    }

    try {
      const page = await this.state.pdfDoc.getPage(pageNum);
      const originalViewport = page.getViewport({ scale: 1.0 });

      this.state.pageWidth = originalViewport.width;
      this.state.pageHeight = originalViewport.height;

      // CALCULAR ESCALA HIGH-DPI:
      // O devicePixelRatio garante nitidez cristalina em telas 125%, 150%, 200% e Retina
      const dpr = Math.max(window.devicePixelRatio || 1, 1);
      const zoom = this.state.zoom;
      const renderScale = zoom * dpr;

      const viewport = page.getViewport({ scale: renderScale });

      // Dimensões CSS (lógicas na tela)
      const cssWidth = Math.floor(originalViewport.width * zoom);
      const cssHeight = Math.floor(originalViewport.height * zoom);

      // Dimensões do buffer de pixel físico dos canvases
      const canvas = this.dom.pdfCanvas;
      const annotCanvas = this.dom.annotationCanvas;

      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.style.width = `${cssWidth}px`;
      canvas.style.height = `${cssHeight}px`;

      annotCanvas.width = Math.floor(viewport.width);
      annotCanvas.height = Math.floor(viewport.height);
      annotCanvas.style.width = `${cssWidth}px`;
      annotCanvas.style.height = `${cssHeight}px`;

      this.dom.pageContainer.style.width = `${cssWidth}px`;
      this.dom.pageContainer.style.height = `${cssHeight}px`;

      // Renderizar o PDF com qualidade vetorial nativa
      const renderContext = {
        canvasContext: this.ctx,
        viewport: viewport
      };

      this.currentRenderTask = page.render(renderContext);
      await this.currentRenderTask.promise;
      this.currentRenderTask = null;

      // Renderizar anotações por cima em alta definição
      this.renderAnnotations();

      // Atualizar miniaturas e status
      this.updateActiveThumbnail(pageNum);
      this.updateAnnotationsListUI();
      this.dom.statusCurrentPage.textContent = pageNum;
      this.dom.pageInput.value = pageNum;
    } catch (err) {
      if (err && (err.name === 'RenderingCancelledException' || err.message?.includes('cancelled'))) {
        return; // Cancelamento normal por zoom rápido
      }
      console.error('Erro ao renderizar página:', err);
    }
  }

  async generateThumbnails() {
    this.dom.thumbnailContainer.innerHTML = '';

    for (let i = 1; i <= this.state.totalPages; i++) {
      const thumbWrapper = document.createElement('div');
      thumbWrapper.className = `thumbnail ${i === this.state.currentPage ? 'thumbnail--active' : ''}`;
      thumbWrapper.dataset.page = i;
      thumbWrapper.draggable = true;
      thumbWrapper.title = `Página ${i}`;

      const thumbCanvas = document.createElement('canvas');
      thumbCanvas.className = 'thumbnail__canvas';

      const thumbLabel = document.createElement('span');
      thumbLabel.className = 'thumbnail__label';
      thumbLabel.textContent = i;

      thumbWrapper.appendChild(thumbCanvas);
      thumbWrapper.appendChild(thumbLabel);
      this.dom.thumbnailContainer.appendChild(thumbWrapper);

      this.renderThumbnailPage(i, thumbCanvas);

      thumbWrapper.addEventListener('click', () => this.goToPage(i));
      thumbWrapper.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        this.showContextMenu(e, i);
      });

      this.attachThumbnailDragEvents(thumbWrapper, i);
    }
  }

  async renderThumbnailPage(pageNum, canvas) {
    try {
      const page = await this.state.pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale: 0.25 });
      canvas.width = viewport.width;
      canvas.height = viewport.height;

      const renderContext = {
        canvasContext: canvas.getContext('2d'),
        viewport: viewport
      };
      await page.render(renderContext).promise;
    } catch (e) {
      console.error(`Erro ao gerar thumbnail da página ${pageNum}:`, e);
    }
  }

  updateActiveThumbnail(pageNum) {
    document.querySelectorAll('.thumbnail').forEach((thumb) => {
      const p = parseInt(thumb.dataset.page);
      if (p === pageNum) {
        thumb.classList.add('thumbnail--active');
        thumb.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } else {
        thumb.classList.remove('thumbnail--active');
      }
    });
  }

  /* ========================================================
     6. ARRASTAR E REORDENAR MINIATURAS
     ======================================================== */
  attachThumbnailDragEvents(el, pageNum) {
    el.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/plain', pageNum);
      el.classList.add('dragging');
    });

    el.addEventListener('dragend', () => {
      el.classList.remove('dragging');
      document.querySelectorAll('.thumbnail').forEach((t) => t.classList.remove('drag-over'));
    });

    el.addEventListener('dragover', (e) => {
      e.preventDefault();
      el.classList.add('drag-over');
    });

    el.addEventListener('dragleave', () => {
      el.classList.remove('drag-over');
    });

    el.addEventListener('drop', async (e) => {
      e.preventDefault();
      el.classList.remove('drag-over');
      const fromPage = parseInt(e.dataTransfer.getData('text/plain'));
      const toPage = pageNum;

      if (fromPage && toPage && fromPage !== toPage) {
        await this.reorderPage(fromPage, toPage);
      }
    });
  }

  async reorderPage(fromPage, toPage) {
    try {
      this.pushUndoState();
      const newDoc = await PDFLib.PDFDocument.create();
      const pageIndices = Array.from({ length: this.state.totalPages }, (_, i) => i);

      const movedItem = pageIndices.splice(fromPage - 1, 1)[0];
      pageIndices.splice(toPage - 1, 0, movedItem);

      const copiedPages = await newDoc.copyPages(this.state.pdfLibDoc, pageIndices);
      copiedPages.forEach((p) => newDoc.addPage(p));

      this.state.annotations.forEach((annot) => {
        if (annot.page === fromPage) annot.page = toPage;
        else if (fromPage < toPage && annot.page > fromPage && annot.page <= toPage) {
          annot.page--;
        } else if (fromPage > toPage && annot.page >= toPage && annot.page < fromPage) {
          annot.page++;
        }
      });

      this.state.pdfLibDoc = newDoc;
      this.state.currentPage = toPage;
      await this.refreshPDF();
      this.showToast(`Página ${fromPage} movida para a posição ${toPage}`, 'success');
    } catch (err) {
      console.error('Erro ao reordenar páginas:', err);
      this.showToast('Erro ao reordenar páginas', 'error');
    }
  }

  /* ========================================================
     7. MANIPULAÇÃO DE PÁGINAS (ROTAÇÃO, ADIÇÃO, EXCLUSÃO)
     ======================================================== */
  async rotatePage(pageNum, degrees) {
    if (!this.state.pdfLibDoc) return;
    try {
      this.pushUndoState();
      const page = this.state.pdfLibDoc.getPage(pageNum - 1);
      const currentRotation = page.getRotation().angle;
      const newRotation = (currentRotation + degrees) % 360;
      page.setRotation(PDFLib.degrees(newRotation));

      await this.refreshPDF();
      this.showToast(`Página ${pageNum} rotacionada em ${degrees}°`, 'success');
    } catch (err) {
      console.error('Erro ao rotacionar página:', err);
      this.showToast('Erro ao rotacionar página', 'error');
    }
  }

  async addBlankPage() {
    if (!this.state.pdfLibDoc) {
      this.showToast('Abra um PDF antes de adicionar páginas.', 'warning');
      return;
    }
    try {
      this.pushUndoState();
      const width = this.state.pageWidth || 595.28;
      const height = this.state.pageHeight || 841.89;

      this.state.pdfLibDoc.insertPage(this.state.currentPage, [width, height]);
      this.state.currentPage++;
      await this.refreshPDF();
      this.showToast('Nova página em branco adicionada!', 'success');
    } catch (err) {
      console.error('Erro ao adicionar página:', err);
      this.showToast('Erro ao adicionar página', 'error');
    }
  }

  promptDeletePage(pageNum = null) {
    const targetPage = pageNum || this.state.currentPage;
    if (this.state.totalPages <= 1) {
      this.showToast('O documento deve ter pelo menos uma página.', 'warning');
      return;
    }
    this.dom.deletePageNumber.textContent = targetPage;
    this.dom.deletePageModal.dataset.targetPage = targetPage;
    this.openModal(this.dom.deletePageModal);
  }

  async confirmDeletePage() {
    const targetPage = parseInt(this.dom.deletePageModal.dataset.targetPage) || this.state.currentPage;
    this.closeAllModals();

    try {
      this.pushUndoState();
      this.state.pdfLibDoc.removePage(targetPage - 1);

      this.state.annotations = this.state.annotations
        .filter((a) => a.page !== targetPage)
        .map((a) => {
          if (a.page > targetPage) a.page--;
          return a;
        });

      if (this.state.currentPage > this.state.pdfLibDoc.getPageCount()) {
        this.state.currentPage = this.state.pdfLibDoc.getPageCount();
      }

      await this.refreshPDF();
      this.showToast(`Página ${targetPage} excluída com sucesso!`, 'success');
    } catch (err) {
      console.error('Erro ao excluir página:', err);
      this.showToast('Erro ao excluir página', 'error');
    }
  }

  async duplicatePage(pageNum) {
    try {
      this.pushUndoState();
      const [copiedPage] = await this.state.pdfLibDoc.copyPages(this.state.pdfLibDoc, [pageNum - 1]);
      this.state.pdfLibDoc.insertPage(pageNum, copiedPage);

      this.state.currentPage = pageNum + 1;
      await this.refreshPDF();
      this.showToast(`Página ${pageNum} duplicada!`, 'success');
    } catch (err) {
      console.error('Erro ao duplicar página:', err);
      this.showToast('Erro ao duplicar página', 'error');
    }
  }

  async extractSinglePage(pageNum) {
    try {
      this.showLoading(`Extraindo página ${pageNum}...`);
      const newDoc = await PDFLib.PDFDocument.create();
      const [copiedPage] = await newDoc.copyPages(this.state.pdfLibDoc, [pageNum - 1]);
      newDoc.addPage(copiedPage);

      const bytes = await newDoc.save();
      const blob = new Blob([bytes], { type: 'application/pdf' });
      this.downloadBlob(blob, `pagina_${pageNum}_${this.state.fileName}`);
      this.showToast(`Página ${pageNum} extraída com sucesso!`, 'success');
    } catch (err) {
      console.error('Erro ao extrair página:', err);
      this.showToast('Erro ao extrair página', 'error');
    } finally {
      this.hideLoading();
    }
  }

  /* ========================================================
     8. GERENCIAMENTO DE FERRAMENTAS E SELEÇÃO
     ======================================================== */
  selectTool(toolName, btn = null) {
    this.closeAllDropdowns();

    // Se o usuário clicar em imagem na toolbar: abrir seletor imediatamente
    if (toolName === 'image') {
      if (!this.state.pdfDoc) {
        this.showToast('Abra um PDF primeiro antes de inserir imagens.', 'warning');
        return;
      }
      this.dom.imageInput.click();
      return;
    }

    if (['rect', 'circle', 'line', 'arrow'].includes(toolName)) {
      this.state.activeTool = 'shapes';
      this.state.shapeType = toolName;
    } else {
      this.state.activeTool = toolName;
    }

    // Se mudar de ferramenta para desenho ou texto, desmarca seleção
    if (toolName !== 'select') {
      this.state.selectedAnnotationId = null;
    }

    document.querySelectorAll('.toolbar__btn[data-tool], .toolbar__dropdown-item[data-tool]').forEach((el) => {
      if (el.dataset.tool === toolName || (['rect', 'circle', 'line', 'arrow'].includes(toolName) && el.dataset.tool === 'shapes')) {
        el.setAttribute('data-active', 'true');
      } else {
        el.removeAttribute('data-active');
      }
    });

    this.updateToolUI();
    this.renderAnnotations();
  }

  updateToolUI() {
    const tool = this.state.activeTool;
    const names = {
      select: 'Selecionar / Mover',
      text: 'Texto',
      draw: 'Desenho Livre',
      shapes: `Forma (${this.state.shapeType})`,
      highlight: 'Destacar',
      image: 'Imagem',
      eraser: 'Borracha'
    };

    if (this.dom.currentToolName) {
      this.dom.currentToolName.textContent = names[tool] || tool;
    }

    // Sincronizar painéis de propriedades da direita
    this.syncPropertiesPanelWithSelected();

    const canvas = this.dom.annotationCanvas;
    if (!canvas) return;

    switch (tool) {
      case 'select': canvas.style.cursor = 'default'; break;
      case 'text': canvas.style.cursor = 'text'; break;
      case 'draw': canvas.style.cursor = 'crosshair'; break;
      case 'shapes': canvas.style.cursor = 'crosshair'; break;
      case 'highlight': canvas.style.cursor = 'crosshair'; break;
      case 'eraser': canvas.style.cursor = 'not-allowed'; break;
    }
  }

  getSelectedAnnotation() {
    if (!this.state.selectedAnnotationId) return null;
    return this.state.annotations.find((a) => a.id === this.state.selectedAnnotationId) || null;
  }

  syncPropertiesPanelWithSelected() {
    // Esconder todos os painéis inicialmente
    [
      this.dom.textProperties,
      this.dom.imageProperties,
      this.dom.drawProperties,
      this.dom.shapeProperties,
      this.dom.highlightProperties,
      this.dom.eraserProperties
    ].forEach((p) => {
      if (p) p.style.display = 'none';
    });

    const selected = this.getSelectedAnnotation();

    if (selected) {
      // Exibir painel específico da anotação selecionada
      if (selected.type === 'text') {
        if (this.dom.textProperties) {
          this.dom.textProperties.style.display = 'block';
          this.dom.fontFamily.value = selected.fontFamily || 'Helvetica';
          this.dom.fontSize.value = selected.fontSize || 16;
          if (this.dom.textFontSizeSlider) this.dom.textFontSizeSlider.value = Math.min(96, Math.max(8, selected.fontSize || 16));
          if (this.dom.textFontSizeSliderVal) this.dom.textFontSizeSliderVal.textContent = `${selected.fontSize || 16}px`;
          this.dom.fontColor.value = selected.color || '#000000';
          this.dom.colorPicker.value = selected.color || '#000000';
          this.dom.sizeSlider.value = Math.min(72, selected.fontSize || 16);
          this.dom.sizeValue.textContent = selected.fontSize || 16;
          this.dom.btnBold.dataset.active = !!selected.bold;
          this.dom.btnItalic.dataset.active = !!selected.italic;
        }
      } else if (selected.type === 'image') {
        if (this.dom.imageProperties) {
          this.dom.imageProperties.style.display = 'block';
          if (this.dom.imageWidthInput) this.dom.imageWidthInput.value = Math.round(selected.width);
          if (this.dom.imageHeightInput) this.dom.imageHeightInput.value = Math.round(selected.height);
          if (this.dom.imgRemoveBg) this.dom.imgRemoveBg.checked = !!selected.removeBg;
          if (this.dom.imgBgToleranceRow) this.dom.imgBgToleranceRow.style.display = selected.removeBg ? 'flex' : 'none';
          if (this.dom.imgEnhanceInkRow) this.dom.imgEnhanceInkRow.style.display = selected.removeBg ? 'flex' : 'none';
          if (this.dom.imgBgTolerance) this.dom.imgBgTolerance.value = selected.bgTolerance || 25;
          if (this.dom.imgBgToleranceVal) this.dom.imgBgToleranceVal.textContent = `${selected.bgTolerance || 25}%`;
          if (this.dom.imgEnhanceInk) this.dom.imgEnhanceInk.checked = selected.enhanceInk !== false;
          if (this.dom.imgOpacity) this.dom.imgOpacity.value = Math.round((selected.opacity !== undefined ? selected.opacity : 1.0) * 100);
          if (this.dom.imgOpacityVal) this.dom.imgOpacityVal.textContent = `${Math.round((selected.opacity !== undefined ? selected.opacity : 1.0) * 100)}%`;
        }
      } else if (selected.type === 'draw') {
        if (this.dom.drawProperties) {
          this.dom.drawProperties.style.display = 'block';
          this.dom.penSize.value = selected.penSize || 3;
          this.dom.penSizeValue.textContent = `${selected.penSize || 3}px`;
          this.dom.penColor.value = selected.color || '#ff0000';
        }
      } else if (['rect', 'circle', 'line', 'arrow'].includes(selected.type)) {
        if (this.dom.shapeProperties) {
          this.dom.shapeProperties.style.display = 'block';
          this.dom.shapeStrokeWidth.value = selected.strokeWidth || 2;
          this.dom.shapeStrokeValue.textContent = `${selected.strokeWidth || 2}px`;
          this.dom.shapeStrokeColor.value = selected.strokeColor || '#ff0000';
          this.dom.shapeFillColor.value = selected.fillColor || '#ffffff';
          this.dom.shapeFillEnabled.checked = !!selected.fillEnabled;
        }
      } else if (selected.type === 'highlight') {
        if (this.dom.highlightProperties) {
          this.dom.highlightProperties.style.display = 'block';
          this.dom.highlightColor.value = selected.color || '#ffff00';
          this.dom.highlightOpacity.value = Math.round((selected.opacity || 0.4) * 100);
          this.dom.highlightOpacityValue.textContent = `${Math.round((selected.opacity || 0.4) * 100)}%`;
        }
      }
    } else {
      // Nenhum selecionado: exibe painel da ferramenta ativa
      const tool = this.state.activeTool;
      if (tool === 'text' && this.dom.textProperties) this.dom.textProperties.style.display = 'block';
      else if (tool === 'draw' && this.dom.drawProperties) this.dom.drawProperties.style.display = 'block';
      else if (tool === 'shapes' && this.dom.shapeProperties) this.dom.shapeProperties.style.display = 'block';
      else if (tool === 'highlight' && this.dom.highlightProperties) this.dom.highlightProperties.style.display = 'block';
      else if (tool === 'eraser' && this.dom.eraserProperties) this.dom.eraserProperties.style.display = 'block';
    }
  }

  // Conversão de coordenadas da tela para pontos PDF (1.0 scale)
  getPDFCoordinates(e) {
    const rect = this.dom.annotationCanvas.getBoundingClientRect();
    const cssX = e.clientX - rect.left;
    const cssY = e.clientY - rect.top;

    return {
      pdfX: cssX / this.state.zoom,
      pdfY: cssY / this.state.zoom,
      rawCssX: cssX,
      rawCssY: cssY
    };
  }

  /* ========================================================
     9. SISTEMA DE BOUNDING BOX E ALÇAS DE REDIMENSIONAMENTO
     ======================================================== */
  getAnnotationBounds(annot) {
    if (annot.type === 'text') {
      const fontSize = annot.fontSize || 16;
      const lines = (annot.text || '').split('\n');

      this.annotCtx.save();
      this.annotCtx.font = `${annot.italic ? 'italic ' : ''}${annot.bold ? 'bold ' : ''}${fontSize}px ${annot.fontFamily}`;
      let maxLineWidth = 0;
      for (const line of lines) {
        const m = this.annotCtx.measureText(line);
        if (m.width > maxLineWidth) maxLineWidth = m.width;
      }
      this.annotCtx.restore();

      const lineHeight = fontSize * 1.25;
      const totalHeight = Math.max(fontSize, lines.length * lineHeight);

      return {
        x: annot.x,
        y: annot.y,
        width: Math.max(30, maxLineWidth),
        height: totalHeight
      };
    } else if (annot.type === 'image' || annot.type === 'rect' || annot.type === 'circle' || annot.type === 'highlight') {
      return {
        x: annot.x,
        y: annot.y,
        width: annot.width || 50,
        height: annot.height || 50
      };
    } else if (annot.type === 'line' || annot.type === 'arrow') {
      const minX = Math.min(annot.x, annot.endX);
      const minY = Math.min(annot.y, annot.endY);
      return {
        x: minX,
        y: minY,
        width: Math.max(15, Math.abs(annot.endX - annot.x)),
        height: Math.max(15, Math.abs(annot.endY - annot.y))
      };
    } else if (annot.type === 'draw' && annot.points && annot.points.length > 0) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      annot.points.forEach((p) => {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      });
      return {
        x: minX,
        y: minY,
        width: Math.max(15, maxX - minX),
        height: Math.max(15, maxY - minY)
      };
    }
    return { x: annot.x || 0, y: annot.y || 0, width: 40, height: 40 };
  }

  // Verifica se o clique acertou uma alça de redimensionamento da anotação selecionada
  hitTestResizeHandle(pdfX, pdfY) {
    const selected = this.getSelectedAnnotation();
    if (!selected) return null;

    // Apenas tipos redimensionáveis
    if (!['text', 'image', 'rect', 'circle', 'highlight'].includes(selected.type)) {
      return null;
    }

    const bounds = this.getAnnotationBounds(selected);
    const handleHitRadius = 10 / this.state.zoom; // raio de clique em pontos PDF

    const handles = {
      nw: { x: bounds.x, y: bounds.y },
      ne: { x: bounds.x + bounds.width, y: bounds.y },
      se: { x: bounds.x + bounds.width, y: bounds.y + bounds.height },
      sw: { x: bounds.x, y: bounds.y + bounds.height }
    };

    for (const [key, pt] of Object.entries(handles)) {
      if (Math.hypot(pt.x - pdfX, pt.y - pdfY) <= handleHitRadius) {
        return key;
      }
    }
    return null;
  }

  /* ========================================================
     10. INTERAÇÃO DO MOUSE NO CANVAS
     ======================================================== */
  onCanvasMouseDown(e) {
    if (!this.state.pdfDoc) return;
    const coords = this.getPDFCoordinates(e);

    // 1. Checar se clicou em uma alça de redimensionamento
    const handle = this.hitTestResizeHandle(coords.pdfX, coords.pdfY);
    if (handle) {
      const selected = this.getSelectedAnnotation();
      this.state.isResizing = true;
      this.state.activeResizeHandle = handle;
      this.state.dragStartX = coords.pdfX;
      this.state.dragStartY = coords.pdfY;
      this.state.initialResizeBounds = {
        ...this.getAnnotationBounds(selected),
        fontSize: selected.fontSize,
        width: selected.width,
        height: selected.height,
        aspectRatio: (selected.width || 1) / (selected.height || 1)
      };
      return;
    }

    const tool = this.state.activeTool;

    if (tool === 'select') {
      const hit = this.hitTestAnnotation(coords.pdfX, coords.pdfY);
      if (hit) {
        this.state.selectedAnnotationId = hit.id;
        this.state.isDraggingAnnotation = true;
        this.state.dragStartX = coords.pdfX;
        this.state.dragStartY = coords.pdfY;
      } else {
        this.state.selectedAnnotationId = null;
      }
      this.syncPropertiesPanelWithSelected();
      this.renderAnnotations();
      this.updateAnnotationsListUI();
    } else if (tool === 'text') {
      this.openTextInput(coords.rawCssX, coords.rawCssY, coords.pdfX, coords.pdfY);
    } else if (tool === 'draw') {
      this.state.isDrawing = true;
      this.state.drawPoints = [{ x: coords.pdfX, y: coords.pdfY }];
    } else if (tool === 'shapes') {
      this.state.isDrawing = true;
      this.state.dragStartX = coords.pdfX;
      this.state.dragStartY = coords.pdfY;
    } else if (tool === 'highlight') {
      this.state.isDrawing = true;
      this.state.dragStartX = coords.pdfX;
      this.state.dragStartY = coords.pdfY;
    } else if (tool === 'eraser') {
      this.eraseAt(coords.pdfX, coords.pdfY);
    }
  }

  onCanvasMouseMove(e) {
    if (!this.state.pdfDoc) return;
    const coords = this.getPDFCoordinates(e);

    // Atualizar cursor conforme hover em alças
    if (this.state.activeTool === 'select' && !this.state.isResizing && !this.state.isDraggingAnnotation) {
      const hoverHandle = this.hitTestResizeHandle(coords.pdfX, coords.pdfY);
      if (hoverHandle === 'nw' || hoverHandle === 'se') {
        this.dom.annotationCanvas.style.cursor = 'nwse-resize';
      } else if (hoverHandle === 'ne' || hoverHandle === 'sw') {
        this.dom.annotationCanvas.style.cursor = 'nesw-resize';
      } else {
        const hit = this.hitTestAnnotation(coords.pdfX, coords.pdfY);
        this.dom.annotationCanvas.style.cursor = hit ? 'move' : 'default';
      }
    }

    // REDIMENSIONANDO COM ALÇA
    if (this.state.isResizing) {
      const selected = this.getSelectedAnnotation();
      if (!selected) return;

      const init = this.state.initialResizeBounds;
      const dx = coords.pdfX - this.state.dragStartX;
      const dy = coords.pdfY - this.state.dragStartY;
      const handle = this.state.activeResizeHandle;

      if (selected.type === 'text') {
        // Redimensionar tamanho da fonte proporcionalmente
        let scaleFactor = 1.0;
        if (handle === 'se') scaleFactor = 1 + (dx + dy) / (init.width + init.height);
        else if (handle === 'sw') scaleFactor = 1 + (-dx + dy) / (init.width + init.height);
        else if (handle === 'ne') scaleFactor = 1 + (dx - dy) / (init.width + init.height);
        else if (handle === 'nw') scaleFactor = 1 + (-dx - dy) / (init.width + init.height);

        const newSize = Math.max(8, Math.min(144, Math.round((init.fontSize || 16) * scaleFactor)));
        selected.fontSize = newSize;

        // Atualizar inputs em tempo real
        this.dom.fontSize.value = newSize;
        if (this.dom.textFontSizeSlider) this.dom.textFontSizeSlider.value = Math.min(96, Math.max(8, newSize));
        if (this.dom.textFontSizeSliderVal) this.dom.textFontSizeSliderVal.textContent = `${newSize}px`;
        this.dom.sizeSlider.value = Math.min(72, newSize);
        this.dom.sizeValue.textContent = newSize;

        this.renderAnnotations();
      } else if (selected.type === 'image') {
        // Redimensionar imagem mantendo proporção
        let newWidth = init.width;
        let newHeight = init.height;

        if (handle === 'se') {
          newWidth = Math.max(20, init.width + dx);
          newHeight = Math.round(newWidth / init.aspectRatio);
        } else if (handle === 'sw') {
          newWidth = Math.max(20, init.width - dx);
          newHeight = Math.round(newWidth / init.aspectRatio);
          selected.x = init.x + (init.width - newWidth);
        } else if (handle === 'ne') {
          newWidth = Math.max(20, init.width + dx);
          newHeight = Math.round(newWidth / init.aspectRatio);
          selected.y = init.y + (init.height - newHeight);
        } else if (handle === 'nw') {
          newWidth = Math.max(20, init.width - dx);
          newHeight = Math.round(newWidth / init.aspectRatio);
          selected.x = init.x + (init.width - newWidth);
          selected.y = init.y + (init.height - newHeight);
        }

        selected.width = newWidth;
        selected.height = newHeight;

        if (this.dom.imageWidthInput) this.dom.imageWidthInput.value = Math.round(newWidth);
        if (this.dom.imageHeightInput) this.dom.imageHeightInput.value = Math.round(newHeight);

        this.renderAnnotations();
      } else if (['rect', 'circle', 'highlight'].includes(selected.type)) {
        if (handle === 'se') {
          selected.width = Math.max(10, init.width + dx);
          selected.height = Math.max(10, init.height + dy);
        } else if (handle === 'sw') {
          const w = Math.max(10, init.width - dx);
          selected.x = init.x + (init.width - w);
          selected.width = w;
          selected.height = Math.max(10, init.height + dy);
        } else if (handle === 'ne') {
          const h = Math.max(10, init.height - dy);
          selected.y = init.y + (init.height - h);
          selected.width = Math.max(10, init.width + dx);
          selected.height = h;
        } else if (handle === 'nw') {
          const w = Math.max(10, init.width - dx);
          const h = Math.max(10, init.height - dy);
          selected.x = init.x + (init.width - w);
          selected.y = init.y + (init.height - h);
          selected.width = w;
          selected.height = h;
        }
        this.renderAnnotations();
      }
      return;
    }

    // ARRASTANDO ANOTAÇÃO INTEIRA
    if (this.state.isDraggingAnnotation && this.state.selectedAnnotationId) {
      const annot = this.getSelectedAnnotation();
      if (annot) {
        const dx = coords.pdfX - this.state.dragStartX;
        const dy = coords.pdfY - this.state.dragStartY;
        annot.x += dx;
        annot.y += dy;
        if (annot.endX !== undefined) annot.endX += dx;
        if (annot.endY !== undefined) annot.endY += dy;
        if (annot.points) {
          annot.points.forEach((p) => {
            p.x += dx;
            p.y += dy;
          });
        }
        this.state.dragStartX = coords.pdfX;
        this.state.dragStartY = coords.pdfY;
        this.renderAnnotations();
      }
    } else if (this.state.isDrawing) {
      if (this.state.activeTool === 'draw') {
        this.state.drawPoints.push({ x: coords.pdfX, y: coords.pdfY });
        this.renderAnnotations();
        this.renderLiveDraw();
      } else if (this.state.activeTool === 'shapes') {
        this.renderAnnotations();
        this.renderLiveShape(coords.pdfX, coords.pdfY);
      } else if (this.state.activeTool === 'highlight') {
        this.renderAnnotations();
        this.renderLiveHighlight(coords.pdfX, coords.pdfY);
      }
    }
  }

  onCanvasMouseUp(e) {
    if (!this.state.pdfDoc) return;
    const coords = this.getPDFCoordinates(e);

    if (this.state.isResizing) {
      this.state.isResizing = false;
      this.state.activeResizeHandle = null;
      this.state.initialResizeBounds = null;
      this.pushUndoState();
      this.renderAnnotations();
      return;
    }

    if (this.state.isDraggingAnnotation) {
      this.state.isDraggingAnnotation = false;
      this.pushUndoState();
    } else if (this.state.isDrawing) {
      this.state.isDrawing = false;

      if (this.state.activeTool === 'draw' && this.state.drawPoints.length > 1) {
        this.addAnnotation({
          type: 'draw',
          points: [...this.state.drawPoints],
          color: this.state.toolSettings.color,
          penSize: this.state.toolSettings.penSize,
          opacity: this.state.toolSettings.opacity
        });
        this.state.drawPoints = [];
      } else if (this.state.activeTool === 'shapes') {
        const x = Math.min(this.state.dragStartX, coords.pdfX);
        const y = Math.min(this.state.dragStartY, coords.pdfY);
        const width = Math.abs(coords.pdfX - this.state.dragStartX);
        const height = Math.abs(coords.pdfY - this.state.dragStartY);

        if (width > 3 || height > 3 || this.state.shapeType === 'line' || this.state.shapeType === 'arrow') {
          this.addAnnotation({
            type: this.state.shapeType,
            x: ['line', 'arrow'].includes(this.state.shapeType) ? this.state.dragStartX : x,
            y: ['line', 'arrow'].includes(this.state.shapeType) ? this.state.dragStartY : y,
            endX: coords.pdfX,
            endY: coords.pdfY,
            width: width,
            height: height,
            strokeColor: this.state.toolSettings.shapeStrokeColor,
            strokeWidth: this.state.toolSettings.shapeStrokeWidth,
            fillColor: this.state.toolSettings.shapeFillColor,
            fillEnabled: this.state.toolSettings.shapeFillEnabled
          });
        }
      } else if (this.state.activeTool === 'highlight') {
        const x = Math.min(this.state.dragStartX, coords.pdfX);
        const y = Math.min(this.state.dragStartY, coords.pdfY);
        const width = Math.abs(coords.pdfX - this.state.dragStartX);
        const height = Math.abs(coords.pdfY - this.state.dragStartY);

        if (width > 3 && height > 3) {
          this.addAnnotation({
            type: 'highlight',
            x: x,
            y: y,
            width: width,
            height: height,
            color: this.state.toolSettings.highlightColor,
            opacity: this.state.toolSettings.highlightOpacity
          });
        }
      }

      this.renderAnnotations();
    }
  }

  /* ========================================================
     11. CAIXA DE TEXTO E EDIÇÃO INLINE
     ======================================================== */
  openTextInput(rawCssX, rawCssY, pdfX, pdfY) {
    this.state.editingAnnotationId = null;
    const input = this.dom.textInputOverlay;
    input.style.display = 'block';
    input.style.left = `${rawCssX}px`;
    input.style.top = `${rawCssY}px`;
    input.style.fontSize = `${this.state.toolSettings.fontSize * this.state.zoom}px`;
    input.style.fontFamily = this.state.toolSettings.fontFamily;
    input.style.color = this.state.toolSettings.color;
    input.style.fontWeight = this.state.toolSettings.bold ? 'bold' : 'normal';
    input.style.fontStyle = this.state.toolSettings.italic ? 'italic' : 'normal';

    input.dataset.pdfX = pdfX;
    input.dataset.pdfY = pdfY;
    input.value = '';
    setTimeout(() => input.focus(), 50);
  }

  startEditingText(annot) {
    this.state.editingAnnotationId = annot.id;
    const input = this.dom.textInputOverlay;
    const cssX = annot.x * this.state.zoom;
    const cssY = annot.y * this.state.zoom;

    input.style.display = 'block';
    input.style.left = `${cssX}px`;
    input.style.top = `${cssY}px`;
    input.style.fontSize = `${(annot.fontSize || 16) * this.state.zoom}px`;
    input.style.fontFamily = annot.fontFamily || 'Helvetica';
    input.style.color = annot.color || '#000000';
    input.style.fontWeight = annot.bold ? 'bold' : 'normal';
    input.style.fontStyle = annot.italic ? 'italic' : 'normal';

    input.dataset.pdfX = annot.x;
    input.dataset.pdfY = annot.y;
    input.value = annot.text || '';
    setTimeout(() => {
      input.focus();
      input.select();
    }, 50);
  }

  commitTextInput() {
    const input = this.dom.textInputOverlay;
    const text = input.value.trim();

    if (this.state.editingAnnotationId) {
      // Editando texto existente
      const annot = this.state.annotations.find((a) => a.id === this.state.editingAnnotationId);
      if (annot) {
        if (text) {
          annot.text = text;
          this.pushUndoState();
        } else {
          this.deleteAnnotation(annot.id);
        }
      }
      this.state.editingAnnotationId = null;
    } else if (text) {
      // Criando novo texto
      const pdfX = parseFloat(input.dataset.pdfX);
      const pdfY = parseFloat(input.dataset.pdfY);

      const newId = this.addAnnotation({
        type: 'text',
        text: text,
        x: pdfX,
        y: pdfY,
        fontSize: this.state.toolSettings.fontSize,
        fontFamily: this.state.toolSettings.fontFamily,
        color: this.state.toolSettings.color,
        bold: this.state.toolSettings.bold,
        italic: this.state.toolSettings.italic
      });

      // Seleciona automaticamente o texto para facilitar movimentação e redimensionamento
      this.state.selectedAnnotationId = newId;
      this.selectTool('select');
    }

    input.style.display = 'none';
    input.value = '';
    this.renderAnnotations();
    this.syncPropertiesPanelWithSelected();
  }

  /* ========================================================
     12. INSERÇÃO E GERENCIAMENTO DE IMAGENS
     ======================================================== */
  async processImageTransparency(originalDataUrl, tolerance = 25, enhanceInk = true) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);

        const imgData = ctx.getImageData(0, 0, w, h);
        const data = imgData.data;

        // Amostrar cantos e bordas para detectar o tom de fundo (papel escaneado/foto)
        const samples = [
          [0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1],
          [Math.floor(w / 2), 0], [Math.floor(w / 2), h - 1],
          [0, Math.floor(h / 2)], [w - 1, Math.floor(h / 2)]
        ];
        let sumR = 0, sumG = 0, sumB = 0;
        samples.forEach(([x, y]) => {
          const idx = (y * w + x) * 4;
          sumR += data[idx];
          sumG += data[idx + 1];
          sumB += data[idx + 2];
        });
        const bgR = sumR / samples.length;
        const bgG = sumG / samples.length;
        const bgB = sumB / samples.length;

        // Limiar de corte baseado na tolerância (1 a 100)
        const threshold = (tolerance / 100) * 220;
        const feather = 20;

        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 4;
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            const a = data[i + 3];

            if (a === 0) continue;

            const distSample = Math.hypot(r - bgR, g - bgG, b - bgB);
            const distPureWhite = Math.hypot(r - 255, g - 255, b - 255);
            const dist = Math.min(distSample, distPureWhite);
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;

            // Limpa bordas externas de 1-2px contra artefatos
            const isBorder = x <= 1 || x >= w - 2 || y <= 1 || y >= h - 2;
            if (isBorder && (dist < threshold + 30 || lum > 190)) {
              data[i + 3] = 0;
              continue;
            }

            if (dist <= threshold || lum > (255 - threshold * 0.75)) {
              data[i + 3] = 0;
            } else if (dist < threshold + feather) {
              const factor = (dist - threshold) / feather;
              data[i + 3] = Math.round(a * Math.max(0, Math.min(1, factor)));
              if (enhanceInk) {
                data[i] = Math.round(r * factor);
                data[i + 1] = Math.round(g * factor);
                data[i + 2] = Math.round(b * factor);
              }
            } else if (enhanceInk) {
              const darkFactor = Math.min(1, lum / 200);
              data[i] = Math.round(r * (1 - (1 - darkFactor) * 0.45));
              data[i + 1] = Math.round(g * (1 - (1 - darkFactor) * 0.45));
              data[i + 2] = Math.round(b * (1 - (1 - darkFactor) * 0.45));
            }
          }
        }

        ctx.putImageData(imgData, 0, 0);
        const resultUrl = canvas.toDataURL('image/png');
        const resImg = new Image();
        resImg.onload = () => {
          this.imageCache.set(resultUrl, resImg);
          resolve(resultUrl);
        };
        resImg.src = resultUrl;
      };
      img.src = originalDataUrl;
    });
  }

  handleImageUpload(file) {
    if (!this.state.pdfDoc) {
      this.showToast('Abra um PDF primeiro antes de inserir imagens.', 'warning');
      return;
    }

    const reader = new FileReader();
    reader.onload = async (e) => {
      const dataUrl = e.target.result;
      const img = new Image();

      img.onload = async () => {
        this.imageCache.set(dataUrl, img);

        const maxWidth = Math.min(260, this.state.pageWidth * 0.45);
        const scale = Math.min(1, maxWidth / img.naturalWidth);
        const w = Math.round(img.naturalWidth * scale);
        const h = Math.round(img.naturalHeight * scale);

        const x = Math.max(10, Math.round((this.state.pageWidth - w) / 2));
        const y = Math.max(10, Math.round((this.state.pageHeight - h) / 2));

        // Processa remoção de fundo por padrão para que a imagem integre como tinta/vetor no PDF
        let processedUrl = dataUrl;
        let removeBg = false;
        try {
          processedUrl = await this.processImageTransparency(dataUrl, 25, true);
          removeBg = true;
        } catch (err) {
          console.warn('Processamento de transparência não pôde ser pré-aplicado:', err);
        }

        const annotId = this.addAnnotation({
          type: 'image',
          originalDataUrl: dataUrl,
          processedDataUrl: processedUrl,
          dataUrl: processedUrl,
          removeBg: removeBg,
          bgTolerance: 25,
          enhanceInk: true,
          opacity: 1.0,
          x: x,
          y: y,
          width: w,
          height: h,
          aspectRatio: w / h
        });

        this.state.selectedAnnotationId = annotId;
        this.selectTool('select');
        this.renderAnnotations();
        this.syncPropertiesPanelWithSelected();

        this.showToast(
          removeBg
            ? 'Imagem inserida com fundo removido! Ela agora se integra perfeitamente ao PDF.'
            : 'Imagem inserida! Você pode ajustar no painel lateral direito.',
          'success'
        );
      };

      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  }

  /* ========================================================
     13. CRIAÇÃO, EXCLUSÃO E TESTE DE COLISÃO DE ANOTAÇÕES
     ======================================================== */
  addAnnotation(data) {
    this.pushUndoState();
    const id = 'annot_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
    const newAnnot = {
      id: id,
      page: this.state.currentPage,
      visible: true,
      ...data
    };
    this.state.annotations.push(newAnnot);
    this.updateAnnotationsListUI();
    return id;
  }

  deleteAnnotation(id) {
    this.pushUndoState();
    this.state.annotations = this.state.annotations.filter((a) => a.id !== id);
    if (this.state.selectedAnnotationId === id) {
      this.state.selectedAnnotationId = null;
    }
    this.renderAnnotations();
    this.syncPropertiesPanelWithSelected();
    this.updateAnnotationsListUI();
    this.showToast('Anotação removida.', 'info');
  }

  eraseAt(pdfX, pdfY) {
    const radius = this.state.toolSettings.eraserSize / this.state.zoom;
    const hit = this.state.annotations.find((a) => {
      if (a.page !== this.state.currentPage) return false;
      if (a.type === 'draw') {
        return a.points.some((p) => Math.hypot(p.x - pdfX, p.y - pdfY) < radius);
      } else {
        const bounds = this.getAnnotationBounds(a);
        return (
          pdfX >= bounds.x - radius &&
          pdfX <= bounds.x + bounds.width + radius &&
          pdfY >= bounds.y - radius &&
          pdfY <= bounds.y + bounds.height + radius
        );
      }
    });

    if (hit) {
      this.deleteAnnotation(hit.id);
    }
  }

  hitTestAnnotation(pdfX, pdfY) {
    // Da mais recente para a mais antiga na página atual
    for (let i = this.state.annotations.length - 1; i >= 0; i--) {
      const a = this.state.annotations[i];
      if (a.page !== this.state.currentPage || !a.visible) continue;

      if (a.type === 'draw') {
        const hit = a.points.some((p) => Math.hypot(p.x - pdfX, p.y - pdfY) < 12);
        if (hit) return a;
      } else {
        const bounds = this.getAnnotationBounds(a);
        if (
          pdfX >= bounds.x - 3 &&
          pdfX <= bounds.x + bounds.width + 3 &&
          pdfY >= bounds.y - 3 &&
          pdfY <= bounds.y + bounds.height + 3
        ) {
          return a;
        }
      }
    }
    return null;
  }

  /* ========================================================
     14. RENDERIZAÇÃO DE ANOTAÇÕES NO CANVAS
     ======================================================== */
  renderAnnotations() {
    const ctx = this.annotCtx;
    const dpr = Math.max(window.devicePixelRatio || 1, 1);
    const scale = this.state.zoom * dpr;

    ctx.clearRect(0, 0, this.dom.annotationCanvas.width, this.dom.annotationCanvas.height);

    const pageAnnots = this.state.annotations.filter(
      (a) => a.page === this.state.currentPage && a.visible
    );

    // 1. Desenhar anotações
    pageAnnots.forEach((annot) => {
      ctx.save();

      switch (annot.type) {
        case 'draw': this.drawFreehand(ctx, annot, scale); break;
        case 'text': this.drawText(ctx, annot, scale); break;
        case 'rect': this.drawRect(ctx, annot, scale); break;
        case 'circle': this.drawCircle(ctx, annot, scale); break;
        case 'line': this.drawLine(ctx, annot, scale); break;
        case 'arrow': this.drawArrow(ctx, annot, scale); break;
        case 'highlight': this.drawHighlight(ctx, annot, scale); break;
        case 'image': this.drawImage(ctx, annot, scale); break;
      }

      ctx.restore();
    });

    // 2. Desenhar Caixa Delimitadora com Alças se houver elemento selecionado
    const selected = this.getSelectedAnnotation();
    if (selected && selected.page === this.state.currentPage) {
      this.drawSelectionBox(ctx, selected, scale, dpr);
    }
  }

  drawSelectionBox(ctx, annot, scale, dpr) {
    const bounds = this.getAnnotationBounds(annot);
    const x = bounds.x * scale;
    const y = bounds.y * scale;
    const w = bounds.width * scale;
    const h = bounds.height * scale;

    ctx.save();

    // Borda delimitadora tracejada
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 1.5 * dpr;
    ctx.setLineDash([4 * dpr, 3 * dpr]);
    ctx.strokeRect(x, y, w, h);

    // Se suportar redimensionamento por alças, desenha 4 quadrados nos cantos
    if (['text', 'image', 'rect', 'circle', 'highlight'].includes(annot.type)) {
      const handleSize = 8 * dpr;
      const half = handleSize / 2;

      ctx.setLineDash([]);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#2563eb';
      ctx.lineWidth = 2 * dpr;

      const corners = [
        [x - half, y - half],               // NW
        [x + w - half, y - half],           // NE
        [x + w - half, y + h - half],       // SE
        [x - half, y + h - half]            // SW
      ];

      corners.forEach(([cx, cy]) => {
        ctx.fillRect(cx, cy, handleSize, handleSize);
        ctx.strokeRect(cx, cy, handleSize, handleSize);
      });
    }

    ctx.restore();
  }

  drawFreehand(ctx, annot, scale) {
    if (!annot.points || annot.points.length < 2) return;
    ctx.beginPath();
    ctx.strokeStyle = annot.color;
    ctx.lineWidth = (annot.penSize || 3) * scale;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = annot.opacity || 1.0;

    ctx.moveTo(annot.points[0].x * scale, annot.points[0].y * scale);
    for (let i = 1; i < annot.points.length; i++) {
      ctx.lineTo(annot.points[i].x * scale, annot.points[i].y * scale);
    }
    ctx.stroke();
  }

  drawText(ctx, annot, scale) {
    const fontSize = (annot.fontSize || 16) * scale;
    ctx.font = `${annot.italic ? 'italic ' : ''}${annot.bold ? 'bold ' : ''}${fontSize}px ${annot.fontFamily || 'Helvetica'}`;
    ctx.fillStyle = annot.color || '#000000';
    ctx.textBaseline = 'top';

    const lines = (annot.text || '').split('\n');
    const lineHeight = fontSize * 1.25;

    lines.forEach((line, idx) => {
      ctx.fillText(line, annot.x * scale, annot.y * scale + idx * lineHeight);
    });
  }

  drawRect(ctx, annot, scale) {
    const x = annot.x * scale;
    const y = annot.y * scale;
    const w = annot.width * scale;
    const h = annot.height * scale;

    if (annot.fillEnabled) {
      ctx.fillStyle = annot.fillColor;
      ctx.fillRect(x, y, w, h);
    }
    ctx.strokeStyle = annot.strokeColor;
    ctx.lineWidth = (annot.strokeWidth || 2) * scale;
    ctx.strokeRect(x, y, w, h);
  }

  drawCircle(ctx, annot, scale) {
    const x = annot.x * scale;
    const y = annot.y * scale;
    const w = annot.width * scale;
    const h = annot.height * scale;

    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h / 2, Math.abs(w / 2), Math.abs(h / 2), 0, 0, 2 * Math.PI);
    if (annot.fillEnabled) {
      ctx.fillStyle = annot.fillColor;
      ctx.fill();
    }
    ctx.strokeStyle = annot.strokeColor;
    ctx.lineWidth = (annot.strokeWidth || 2) * scale;
    ctx.stroke();
  }

  drawLine(ctx, annot, scale) {
    ctx.beginPath();
    ctx.moveTo(annot.x * scale, annot.y * scale);
    ctx.lineTo(annot.endX * scale, annot.endY * scale);
    ctx.strokeStyle = annot.strokeColor;
    ctx.lineWidth = (annot.strokeWidth || 2) * scale;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  drawArrow(ctx, annot, scale) {
    const fromX = annot.x * scale;
    const fromY = annot.y * scale;
    const toX = annot.endX * scale;
    const toY = annot.endY * scale;
    const headLength = 14 * scale;
    const angle = Math.atan2(toY - fromY, toX - fromX);

    ctx.beginPath();
    ctx.moveTo(fromX, fromY);
    ctx.lineTo(toX, toY);
    ctx.strokeStyle = annot.strokeColor;
    ctx.lineWidth = (annot.strokeWidth || 2) * scale;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(toX, toY);
    ctx.lineTo(toX - headLength * Math.cos(angle - Math.PI / 6), toY - headLength * Math.sin(angle - Math.PI / 6));
    ctx.moveTo(toX, toY);
    ctx.lineTo(toX - headLength * Math.cos(angle + Math.PI / 6), toY - headLength * Math.sin(angle + Math.PI / 6));
    ctx.stroke();
  }

  drawHighlight(ctx, annot, scale) {
    ctx.fillStyle = annot.color;
    ctx.globalAlpha = annot.opacity || 0.4;
    ctx.fillRect(annot.x * scale, annot.y * scale, annot.width * scale, annot.height * scale);
  }

  drawImage(ctx, annot, scale) {
    const targetUrl = (annot.removeBg && annot.processedDataUrl) ? annot.processedDataUrl : (annot.dataUrl || annot.originalDataUrl);
    let img = this.imageCache.get(targetUrl);
    if (!img) {
      img = new Image();
      img.onload = () => {
        this.imageCache.set(targetUrl, img);
        this.renderAnnotations();
      };
      img.src = targetUrl;
      return;
    }

    if (img.complete && img.naturalWidth > 0) {
      ctx.save();
      if (annot.opacity !== undefined) {
        ctx.globalAlpha = annot.opacity;
      }
      ctx.drawImage(img, annot.x * scale, annot.y * scale, annot.width * scale, annot.height * scale);
      ctx.restore();
    }
  }

  renderLiveDraw() {
    if (this.state.drawPoints.length < 2) return;
    const ctx = this.annotCtx;
    const dpr = Math.max(window.devicePixelRatio || 1, 1);
    const scale = this.state.zoom * dpr;

    ctx.save();
    ctx.beginPath();
    ctx.strokeStyle = this.state.toolSettings.color;
    ctx.lineWidth = (this.state.toolSettings.penSize || 3) * scale;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.moveTo(this.state.drawPoints[0].x * scale, this.state.drawPoints[0].y * scale);
    for (let i = 1; i < this.state.drawPoints.length; i++) {
      ctx.lineTo(this.state.drawPoints[i].x * scale, this.state.drawPoints[i].y * scale);
    }
    ctx.stroke();
    ctx.restore();
  }

  renderLiveShape(curX, curY) {
    const ctx = this.annotCtx;
    const dpr = Math.max(window.devicePixelRatio || 1, 1);
    const scale = this.state.zoom * dpr;

    ctx.save();
    const shape = this.state.shapeType;
    ctx.strokeStyle = this.state.toolSettings.shapeStrokeColor;
    ctx.lineWidth = (this.state.toolSettings.shapeStrokeWidth || 2) * scale;

    if (shape === 'rect') {
      const x = Math.min(this.state.dragStartX, curX) * scale;
      const y = Math.min(this.state.dragStartY, curY) * scale;
      const w = Math.abs(curX - this.state.dragStartX) * scale;
      const h = Math.abs(curY - this.state.dragStartY) * scale;
      if (this.state.toolSettings.shapeFillEnabled) {
        ctx.fillStyle = this.state.toolSettings.shapeFillColor;
        ctx.fillRect(x, y, w, h);
      }
      ctx.strokeRect(x, y, w, h);
    } else if (shape === 'circle') {
      const x = Math.min(this.state.dragStartX, curX) * scale;
      const y = Math.min(this.state.dragStartY, curY) * scale;
      const w = Math.abs(curX - this.state.dragStartX) * scale;
      const h = Math.abs(curY - this.state.dragStartY) * scale;
      ctx.beginPath();
      ctx.ellipse(x + w / 2, y + h / 2, Math.abs(w / 2), Math.abs(h / 2), 0, 0, 2 * Math.PI);
      if (this.state.toolSettings.shapeFillEnabled) {
        ctx.fillStyle = this.state.toolSettings.shapeFillColor;
        ctx.fill();
      }
      ctx.stroke();
    } else if (shape === 'line' || shape === 'arrow') {
      ctx.beginPath();
      ctx.moveTo(this.state.dragStartX * scale, this.state.dragStartY * scale);
      ctx.lineTo(curX * scale, curY * scale);
      ctx.stroke();
    }
    ctx.restore();
  }

  renderLiveHighlight(curX, curY) {
    const ctx = this.annotCtx;
    const dpr = Math.max(window.devicePixelRatio || 1, 1);
    const scale = this.state.zoom * dpr;

    ctx.save();
    ctx.fillStyle = this.state.toolSettings.highlightColor;
    ctx.globalAlpha = this.state.toolSettings.highlightOpacity;

    const x = Math.min(this.state.dragStartX, curX) * scale;
    const y = Math.min(this.state.dragStartY, curY) * scale;
    const w = Math.abs(curX - this.state.dragStartX) * scale;
    const h = Math.abs(curY - this.state.dragStartY) * scale;

    ctx.fillRect(x, y, w, h);
    ctx.restore();
  }

  /* ========================================================
     15. LISTA DE ANOTAÇÕES (SIDEBAR DIREITA)
     ======================================================== */
  updateAnnotationsListUI() {
    const list = this.dom.annotationsList;
    const pageAnnots = this.state.annotations.filter((a) => a.page === this.state.currentPage);

    this.dom.annotationCount.textContent = pageAnnots.length;
    list.innerHTML = '';

    if (pageAnnots.length === 0) {
      list.innerHTML = '<p class="annotations-list__empty">Nenhuma anotação nesta página</p>';
      return;
    }

    const icons = {
      draw: 'fa-pencil-alt',
      text: 'fa-font',
      rect: 'fa-square',
      circle: 'fa-circle',
      line: 'fa-minus',
      arrow: 'fa-long-arrow-alt-right',
      highlight: 'fa-highlighter',
      image: 'fa-image'
    };

    pageAnnots.forEach((annot, index) => {
      const item = document.createElement('div');
      item.className = `annotation-item ${annot.id === this.state.selectedAnnotationId ? 'annotation-item--active' : ''}`;
      item.dataset.annotationId = annot.id;

      const iconClass = icons[annot.type] || 'fa-tag';
      const labelText =
        annot.type === 'text'
          ? `Texto: "${(annot.text || '').substring(0, 16)}..."`
          : annot.type === 'image'
          ? `Imagem (${Math.round(annot.width)}x${Math.round(annot.height)})`
          : `${annot.type} #${index + 1}`;

      item.innerHTML = `
        <i class="fas ${iconClass} annotation-item__icon"></i>
        <span class="annotation-item__label">${labelText}</span>
        <div class="annotation-item__actions">
          <button class="annotation-item__btn" data-action="toggleVisibility" title="${annot.visible ? 'Ocultar' : 'Exibir'}">
            <i class="fas ${annot.visible ? 'fa-eye' : 'fa-eye-slash'}"></i>
          </button>
          <button class="annotation-item__btn" data-action="deleteAnnotation" title="Excluir">
            <i class="fas fa-trash-alt"></i>
          </button>
        </div>
      `;

      item.addEventListener('click', (e) => {
        if (!e.target.closest('.annotation-item__btn')) {
          this.state.selectedAnnotationId = annot.id;
          this.selectTool('select');
          this.renderAnnotations();
          this.updateAnnotationsListUI();
        }
      });

      item.querySelector('[data-action="toggleVisibility"]').addEventListener('click', (e) => {
        e.stopPropagation();
        annot.visible = !annot.visible;
        this.renderAnnotations();
        this.updateAnnotationsListUI();
      });

      item.querySelector('[data-action="deleteAnnotation"]').addEventListener('click', (e) => {
        e.stopPropagation();
        this.deleteAnnotation(annot.id);
      });

      list.appendChild(item);
    });
  }

  /* ========================================================
     16. NAVEGAÇÃO E ZOOM NATIVO
     ======================================================== */
  goToPage(pageNum) {
    if (pageNum < 1 || pageNum > this.state.totalPages) return;
    this.state.currentPage = pageNum;
    this.renderPage(pageNum);
  }

  prevPage() {
    if (this.state.currentPage > 1) this.goToPage(this.state.currentPage - 1);
  }

  nextPage() {
    if (this.state.currentPage < this.state.totalPages) this.goToPage(this.state.currentPage + 1);
  }

  zoomIn() {
    if (this.state.zoom < 3.5) this.setZoom(this.state.zoom + 0.25);
  }

  zoomOut() {
    if (this.state.zoom > 0.35) this.setZoom(this.state.zoom - 0.25);
  }

  setZoom(val) {
    this.state.zoom = Math.round(val * 100) / 100;
    const percent = Math.round(this.state.zoom * 100);
    this.dom.zoomLevel.textContent = `${percent}%`;
    this.dom.statusZoom.textContent = `${percent}%`;
    this.renderPage(this.state.currentPage);
  }

  zoomFitPage() {
    const areaHeight = this.dom.canvasArea.clientHeight - 80;
    if (this.state.pageHeight && areaHeight > 0) {
      this.setZoom(areaHeight / this.state.pageHeight);
    }
  }

  zoomFitWidth() {
    const areaWidth = this.dom.canvasArea.clientWidth - 80;
    if (this.state.pageWidth && areaWidth > 0) {
      this.setZoom(areaWidth / this.state.pageWidth);
    }
  }

  /* ========================================================
     17. HISTÓRICO (UNDO / REDO)
     ======================================================== */
  pushUndoState() {
    const snapshot = {
      annotations: JSON.parse(JSON.stringify(this.state.annotations)),
      currentPage: this.state.currentPage
    };
    this.state.undoStack.push(snapshot);
    this.state.redoStack = [];
    this.updateUndoRedoUI();
  }

  undo() {
    if (this.state.undoStack.length === 0) return;

    const currentSnapshot = {
      annotations: JSON.parse(JSON.stringify(this.state.annotations)),
      currentPage: this.state.currentPage
    };
    this.state.redoStack.push(currentSnapshot);

    const prev = this.state.undoStack.pop();
    this.state.annotations = prev.annotations;
    this.state.selectedAnnotationId = null;
    this.renderAnnotations();
    this.syncPropertiesPanelWithSelected();
    this.updateAnnotationsListUI();
    this.updateUndoRedoUI();
    this.showToast('Ação desfeita.', 'info');
  }

  redo() {
    if (this.state.redoStack.length === 0) return;

    const currentSnapshot = {
      annotations: JSON.parse(JSON.stringify(this.state.annotations)),
      currentPage: this.state.currentPage
    };
    this.state.undoStack.push(currentSnapshot);

    const next = this.state.redoStack.pop();
    this.state.annotations = next.annotations;
    this.state.selectedAnnotationId = null;
    this.renderAnnotations();
    this.syncPropertiesPanelWithSelected();
    this.updateAnnotationsListUI();
    this.updateUndoRedoUI();
    this.showToast('Ação refeita.', 'info');
  }

  updateUndoRedoUI() {
    if (this.dom.undoBtn) this.dom.undoBtn.disabled = this.state.undoStack.length === 0;
    if (this.dom.redoBtn) this.dom.redoBtn.disabled = this.state.redoStack.length === 0;
  }

  /* ========================================================
     18. SALVAR / BAIXAR PDF(S) COM ANOTAÇÕES
     ======================================================== */
  getSelectedSaveScope() {
    const checked = document.querySelector('input[name="saveScope"]:checked');
    return checked ? checked.value : 'current';
  }

  openSaveModal() {
    if (!this.state.pdfLibDoc) {
      this.showToast('Abra um PDF antes de salvar.', 'warning');
      return;
    }

    this.saveCurrentStateToActiveDoc();
    const multiCount = this.state.documents.length;

    if (this.dom.saveScopeGroup) {
      if (multiCount > 1) {
        this.dom.saveScopeGroup.style.display = 'flex';
        if (this.dom.saveDocsCount) this.dom.saveDocsCount.textContent = multiCount;
        if (this.dom.saveCurrentDocName) this.dom.saveCurrentDocName.textContent = this.state.fileName;
      } else {
        this.dom.saveScopeGroup.style.display = 'none';
        const currentRadio = document.querySelector('input[name="saveScope"][value="current"]');
        if (currentRadio) currentRadio.checked = true;
      }
    }

    this.updateSaveModalUI();
    this.openModal(this.dom.saveModal);
  }

  updateSaveModalUI() {
    const scope = this.getSelectedSaveScope();
    const baseName = (this.state.fileName || 'documento.pdf').replace(/\.pdf$/i, '');
    const count = this.state.documents.length;

    if (this.dom.saveFileNameGroup) {
      this.dom.saveFileNameGroup.style.display = scope === 'separateIndividual' ? 'none' : 'flex';
    }

    if (scope === 'current') {
      this.dom.saveFileName.value = `${baseName}_editado.pdf`;
      if (this.dom.saveConfirmBtn) {
        this.dom.saveConfirmBtn.innerHTML = '<i class="fas fa-download"></i> Baixar PDF';
      }
    } else if (scope === 'separateIndividual') {
      if (this.dom.saveConfirmBtn) {
        this.dom.saveConfirmBtn.innerHTML = `<i class="fas fa-download"></i> Baixar ${count} PDFs Separados`;
      }
    } else if (scope === 'separateZip') {
      this.dom.saveFileName.value = 'coruja_pdfs_separados.zip';
      if (this.dom.saveConfirmBtn) {
        this.dom.saveConfirmBtn.innerHTML = '<i class="fas fa-file-archive"></i> Baixar Pacote .ZIP';
      }
    } else if (scope === 'mergedOne') {
      this.dom.saveFileName.value = 'coruja_pdfs_unidos.pdf';
      if (this.dom.saveConfirmBtn) {
        this.dom.saveConfirmBtn.innerHTML = '<i class="fas fa-object-group"></i> Unir e Baixar PDF Único';
      }
    }
  }

  async buildExportBytesForDoc(docEntry, flatten) {
    const currentBytes = await docEntry.pdfLibDoc.save();
    const exportDoc = await PDFLib.PDFDocument.load(currentBytes);

    if (flatten && docEntry.annotations && docEntry.annotations.length > 0) {
      await this.embedAnnotationsIntoPDF(exportDoc, docEntry.annotations);
    }

    return await exportDoc.save();
  }

  async confirmSave() {
    this.saveCurrentStateToActiveDoc();
    const scope = this.getSelectedSaveScope();
    const flatten = this.dom.saveFlattenAnnotations.checked;
    const rawFileName = this.dom.saveFileName.value.trim();
    this.closeAllModals();

    try {
      if (scope === 'current') {
        const fileName = rawFileName || `${this.state.fileName.replace(/\.pdf$/i, '')}_editado.pdf`;
        this.showLoading('Gerando PDF em alta definição...', 50);

        const activeEntry = {
          pdfLibDoc: this.state.pdfLibDoc,
          annotations: this.state.annotations
        };
        const finalBytes = await this.buildExportBytesForDoc(activeEntry, flatten);
        const blob = new Blob([finalBytes], { type: 'application/pdf' });
        this.downloadBlob(blob, fileName);

        this.showToast(`Arquivo "${fileName}" salvo com sucesso!`, 'success');
      } else if (scope === 'separateIndividual') {
        const docs = this.state.documents;
        for (let i = 0; i < docs.length; i++) {
          const doc = docs[i];
          const pct = Math.round(((i + 1) / docs.length) * 100);
          this.showLoading(`Preparando ${doc.fileName} (${i + 1}/${docs.length})...`, pct);

          const finalBytes = await this.buildExportBytesForDoc(doc, flatten);
          const outName = `${doc.fileName.replace(/\.pdf$/i, '')}_editado.pdf`;
          const blob = new Blob([finalBytes], { type: 'application/pdf' });
          this.downloadBlob(blob, outName);

          if (i < docs.length - 1) {
            await new Promise((resolve) => setTimeout(resolve, 260));
          }
        }
        this.showToast(`${docs.length} PDFs baixados separadamente!`, 'success');
      } else if (scope === 'separateZip') {
        let zipName = rawFileName || 'coruja_pdfs_separados.zip';
        if (!zipName.toLowerCase().endsWith('.zip')) zipName += '.zip';

        const docs = this.state.documents;
        const zip = typeof window.JSZip !== 'undefined' ? new window.JSZip() : null;
        const zipEntries = [];
        const usedNames = new Map();

        for (let i = 0; i < docs.length; i++) {
          const doc = docs[i];
          const pct = Math.round(((i + 1) / docs.length) * 85);
          this.showLoading(`Empacotando ${doc.fileName} (${i + 1}/${docs.length})...`, pct);

          const finalBytes = await this.buildExportBytesForDoc(doc, flatten);
          let outName = `${doc.fileName.replace(/\.pdf$/i, '')}_editado.pdf`;
          if (usedNames.has(outName)) {
            const n = usedNames.get(outName) + 1;
            usedNames.set(outName, n);
            outName = `${doc.fileName.replace(/\.pdf$/i, '')}_editado_${n}.pdf`;
          } else {
            usedNames.set(outName, 1);
          }

          if (zip) zip.file(outName, finalBytes);
          else zipEntries.push({ name: outName, data: finalBytes });
        }

        this.showLoading('Compactando arquivo .ZIP...', 95);
        const zipBlob = zip
          ? await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' })
          : this.createZipBlobFallback(zipEntries);

        this.downloadBlob(zipBlob, zipName);
        this.showToast(`${docs.length} PDFs salvos no pacote "${zipName}"!`, 'success');
      } else if (scope === 'mergedOne') {
        let outName = rawFileName || 'coruja_pdfs_unidos.pdf';
        if (!outName.toLowerCase().endsWith('.pdf')) outName += '.pdf';

        const docs = this.state.documents;
        const mergedDoc = await PDFLib.PDFDocument.create();

        for (let i = 0; i < docs.length; i++) {
          const doc = docs[i];
          const pct = Math.round(((i + 1) / docs.length) * 90);
          this.showLoading(`Unindo ${doc.fileName} (${i + 1}/${docs.length})...`, pct);

          const bytes = await this.buildExportBytesForDoc(doc, flatten);
          const loaded = await PDFLib.PDFDocument.load(bytes);
          const copiedPages = await mergedDoc.copyPages(loaded, loaded.getPageIndices());
          copiedPages.forEach((p) => mergedDoc.addPage(p));
        }

        this.showLoading('Finalizando arquivo único...', 98);
        const mergedBytes = await mergedDoc.save();
        const blob = new Blob([mergedBytes], { type: 'application/pdf' });
        this.downloadBlob(blob, outName);

        this.showToast(`${docs.length} PDFs unidos e salvos em "${outName}"!`, 'success');
      }
    } catch (err) {
      console.error('Erro ao salvar PDF:', err);
      this.showToast('Erro ao salvar PDF: ' + err.message, 'error');
    } finally {
      this.hideLoading();
    }
  }

  async embedAnnotationsIntoPDF(pdfDoc, annotationsList = this.state.annotations) {
    const totalPages = pdfDoc.getPageCount();
    const annotations = annotationsList || [];

    // Pré-carregar todas as imagens das anotações se houver
    const imagePromises = [];
    annotations.forEach((annot) => {
      if (annot.type === 'image') {
        const url = (annot.removeBg && annot.processedDataUrl) ? annot.processedDataUrl : (annot.dataUrl || annot.originalDataUrl);
        if (url && !this.imageCache.has(url)) {
          imagePromises.push(
            new Promise((resolve) => {
              const img = new Image();
              img.onload = () => {
                this.imageCache.set(url, img);
                resolve();
              };
              img.onerror = resolve;
              img.src = url;
            })
          );
        }
      }
    });
    if (imagePromises.length > 0) await Promise.all(imagePromises);

    for (let p = 1; p <= totalPages; p++) {
      const pageAnnots = annotations.filter((a) => a.page === p && a.visible);
      if (pageAnnots.length === 0) continue;

      const pdfPage = pdfDoc.getPage(p - 1);
      const { width, height } = pdfPage.getSize();

      // Canvas offscreen em escala 2.5x para resolução impecável de impressão
      const offCanvas = document.createElement('canvas');
      const scale = 2.5;
      offCanvas.width = Math.floor(width * scale);
      offCanvas.height = Math.floor(height * scale);
      const offCtx = offCanvas.getContext('2d');

      pageAnnots.forEach((annot) => {
        offCtx.save();
        switch (annot.type) {
          case 'draw': this.drawFreehand(offCtx, annot, scale); break;
          case 'text': this.drawText(offCtx, annot, scale); break;
          case 'rect': this.drawRect(offCtx, annot, scale); break;
          case 'circle': this.drawCircle(offCtx, annot, scale); break;
          case 'line': this.drawLine(offCtx, annot, scale); break;
          case 'arrow': this.drawArrow(offCtx, annot, scale); break;
          case 'highlight': this.drawHighlight(offCtx, annot, scale); break;
          case 'image': this.drawImage(offCtx, annot, scale); break;
        }
        offCtx.restore();
      });

      const dataUrl = offCanvas.toDataURL('image/png');
      const pngImage = await pdfDoc.embedPng(dataUrl);

      pdfPage.drawImage(pngImage, {
        x: 0,
        y: 0,
        width: width,
        height: height
      });
    }
  }

  /* ========================================================
     19. MESCLAR E DIVIDIR
     ======================================================== */
  openMergeModal() {
    this.saveCurrentStateToActiveDoc();
    this.state.mergeFiles = [];
    if (this.state.documents.length > 0) {
      this.state.documents.forEach((doc) => {
        this.state.mergeFiles.push({
          name: doc.fileName,
          size: doc.fileSize,
          bytes: doc.pdfBytes
        });
      });
    } else if (this.state.pdfBytes) {
      this.state.mergeFiles.push({
        name: this.state.fileName,
        size: this.state.fileSize,
        bytes: this.state.pdfBytes
      });
    }
    this.renderMergeFileList();
    this.openModal(this.dom.mergeModal);
  }

  renderMergeFileList() {
    const list = this.dom.mergeFileList;
    list.innerHTML = '';

    this.state.mergeFiles.forEach((item, index) => {
      const el = document.createElement('div');
      el.className = 'merge-file-item';
      el.draggable = true;
      el.dataset.index = index;

      el.innerHTML = `
        <i class="fas fa-grip-vertical merge-file-item__grip"></i>
        <i class="fas fa-file-pdf merge-file-item__icon"></i>
        <span class="merge-file-item__name">${item.name}</span>
        <span class="merge-file-item__size">${this.formatFileSize(item.size)}</span>
        <button class="merge-file-item__remove" title="Remover">
          <i class="fas fa-times"></i>
        </button>
      `;

      el.querySelector('.merge-file-item__remove').addEventListener('click', () => {
        this.state.mergeFiles.splice(index, 1);
        this.renderMergeFileList();
      });

      list.appendChild(el);
    });

    this.dom.mergeConfirmBtn.disabled = this.state.mergeFiles.length < 2;
  }

  async confirmMerge() {
    if (this.state.mergeFiles.length < 2) {
      this.showToast('Adicione pelo menos 2 arquivos PDF para mesclar.', 'warning');
      return;
    }

    this.closeAllModals();
    this.showLoading('Mesclando arquivos PDF...');

    try {
      this.saveCurrentStateToActiveDoc();
      const mergedPdf = await PDFLib.PDFDocument.create();

      for (const item of this.state.mergeFiles) {
        const doc = await PDFLib.PDFDocument.load(item.bytes);
        const copiedPages = await mergedPdf.copyPages(doc, doc.getPageIndices());
        copiedPages.forEach((p) => mergedPdf.addPage(p));
      }

      const mergedBytes = await mergedPdf.save();
      const docEntry = await this.createDocumentEntry('documento_mesclado.pdf', mergedBytes.byteLength, mergedBytes);
      this.state.documents.push(docEntry);
      await this.loadDocIntoActiveState(docEntry);

      this.showToast('PDFs mesclados com sucesso em uma nova aba!', 'success');
    } catch (err) {
      console.error('Erro ao mesclar PDFs:', err);
      this.showToast('Erro ao mesclar PDFs: ' + err.message, 'error');
    } finally {
      this.hideLoading();
    }
  }

  openSplitModal() {
    if (!this.state.pdfLibDoc) {
      this.showToast('Abra um PDF antes de dividir.', 'warning');
      return;
    }
    this.dom.splitTotalPages.textContent = this.state.totalPages;
    this.dom.splitPageRange.value = `1-${Math.min(3, this.state.totalPages)}`;
    if (this.dom.splitCustomRanges && !this.dom.splitCustomRanges.value.trim()) {
      const mid = Math.max(1, Math.ceil(this.state.totalPages / 2));
      this.dom.splitCustomRanges.value =
        this.state.totalPages > 1 ? `1-${mid}; ${mid + 1}-${this.state.totalPages}` : '1';
    }
    this.updateSplitModalUI();
    this.openModal(this.dom.splitModal);
  }

  getSelectedSplitMode() {
    const checked = document.querySelector('input[name="splitMode"]:checked');
    return checked ? checked.value : 'fixedZip';
  }

  updateSplitModalUI() {
    const mode = this.getSelectedSplitMode();

    if (this.dom.splitFixedGroup) {
      this.dom.splitFixedGroup.style.display = mode === 'fixedZip' ? 'flex' : 'none';
    }
    if (this.dom.splitCustomGroup) {
      this.dom.splitCustomGroup.style.display = mode === 'customZip' ? 'flex' : 'none';
    }
    if (this.dom.splitSingleGroup) {
      this.dom.splitSingleGroup.style.display =
        mode === 'extract' || mode === 'remove' ? 'flex' : 'none';
    }

    if (this.dom.splitConfirmBtn) {
      if (mode === 'fixedZip' || mode === 'customZip') {
        this.dom.splitConfirmBtn.innerHTML = '<i class="fas fa-file-archive"></i> Dividir e Baixar ZIP';
        this.dom.splitConfirmBtn.className = 'modal__btn modal__btn--primary';
      } else if (mode === 'extract') {
        this.dom.splitConfirmBtn.innerHTML = '<i class="fas fa-file-export"></i> Extrair PDF';
        this.dom.splitConfirmBtn.className = 'modal__btn modal__btn--primary';
      } else if (mode === 'remove') {
        this.dom.splitConfirmBtn.innerHTML = '<i class="fas fa-trash-alt"></i> Remover Páginas';
        this.dom.splitConfirmBtn.className = 'modal__btn modal__btn--danger';
      }
    }

    this.updateSplitPreview();
  }

  formatPagesSummary(pages) {
    if (!pages || pages.length === 0) return '';
    if (pages.length === 1) return `pág. ${pages[0]}`;
    // Agrupar sequências contínuas em intervalos (ex: 1,2,3,5 -> 1-3, 5)
    const ranges = [];
    let start = pages[0];
    let prev = pages[0];
    for (let i = 1; i < pages.length; i++) {
      if (pages[i] === prev + 1) {
        prev = pages[i];
      } else {
        ranges.push(start === prev ? `${start}` : `${start}-${prev}`);
        start = pages[i];
        prev = pages[i];
      }
    }
    ranges.push(start === prev ? `${start}` : `${start}-${prev}`);
    return `págs. ${ranges.join(', ')}`;
  }

  computeSplitGroups() {
    const mode = this.getSelectedSplitMode();
    const total = this.state.totalPages;
    const baseName = (this.state.fileName || 'documento.pdf').replace(/\.pdf$/i, '');

    if (mode === 'fixedZip') {
      const chunkSize = Math.max(1, parseInt(this.dom.splitChunkSize?.value) || 1);
      const optionalRange = (this.dom.splitFixedRange?.value || '').trim();
      const targetPages = optionalRange
        ? this.parsePageRange(optionalRange, total)
        : Array.from({ length: total }, (_, i) => i + 1);

      if (targetPages.length === 0) return [];

      const chunks = [];
      for (let i = 0; i < targetPages.length; i += chunkSize) {
        chunks.push(targetPages.slice(i, i + chunkSize));
      }

      const padWidth = String(chunks.length).length;
      return chunks.map((pages, idx) => {
        const partNum = String(idx + 1).padStart(Math.max(2, padWidth), '0');
        const rangeSlug =
          pages.length === 1
            ? `p${pages[0]}`
            : `p${pages[0]}-${pages[pages.length - 1]}`;
        return {
          fileName: `${baseName}_parte_${partNum}_${rangeSlug}.pdf`,
          pages: pages,
          summary: this.formatPagesSummary(pages)
        };
      });
    }

    if (mode === 'customZip') {
      const raw = (this.dom.splitCustomRanges?.value || '').trim();
      if (!raw) return [];
      const segments = raw.split(/[;\n]+/).map((s) => s.trim()).filter(Boolean);
      const groups = [];
      const padWidth = String(segments.length).length;

      segments.forEach((seg) => {
        const pages = this.parsePageRange(seg, total);
        if (pages.length > 0) {
          const partNum = String(groups.length + 1).padStart(Math.max(2, padWidth), '0');
          const cleanSlug = seg.replace(/\s+/g, '').replace(/[^0-9,-]/g, '');
          groups.push({
            fileName: `${baseName}_parte_${partNum}_p${cleanSlug || pages.join('-')}.pdf`,
            pages: pages,
            summary: this.formatPagesSummary(pages)
          });
        }
      });
      return groups;
    }

    return [];
  }

  updateSplitPreview() {
    if (!this.dom.splitPreviewBox || !this.dom.splitPreviewContent) return;
    const mode = this.getSelectedSplitMode();
    const content = this.dom.splitPreviewContent;
    content.innerHTML = '';

    if (mode === 'fixedZip' || mode === 'customZip') {
      const groups = this.computeSplitGroups();
      if (groups.length === 0) {
        content.innerHTML = '<span>Informe um intervalo válido para visualizar os arquivos do ZIP.</span>';
        return;
      }

      const maxShow = 24;
      groups.slice(0, maxShow).forEach((g, idx) => {
        const chip = document.createElement('span');
        chip.className = 'split-preview__chip';
        chip.innerHTML = `<i class="fas fa-file-pdf"></i> Parte ${idx + 1}: ${g.summary}`;
        content.appendChild(chip);
      });

      if (groups.length > maxShow) {
        const more = document.createElement('span');
        more.className = 'split-preview__chip';
        more.textContent = `+ ${groups.length - maxShow} arquivo(s) (total: ${groups.length} PDFs no ZIP)`;
        content.appendChild(more);
      }
    } else {
      const pages = this.parsePageRange(this.dom.splitPageRange?.value || '', this.state.totalPages);
      if (pages.length === 0) {
        content.innerHTML = '<span>Nenhuma página válida selecionada.</span>';
        return;
      }
      const actionLabel = mode === 'extract' ? 'Extrair em 1 PDF' : 'Remover do documento';
      const chip = document.createElement('span');
      chip.className = 'split-preview__chip';
      chip.innerHTML = `<i class="fas fa-file-pdf"></i> ${actionLabel}: ${this.formatPagesSummary(pages)} (${pages.length} pág.)`;
      content.appendChild(chip);
    }
  }

  parsePageRange(rangeStr, maxPages) {
    const pages = new Set();
    const parts = rangeStr.split(',');

    for (const part of parts) {
      const trimmed = part.trim();
      if (!trimmed) continue;

      if (trimmed.includes('-')) {
        const [startStr, endStr] = trimmed.split('-');
        const start = parseInt(startStr);
        const end = parseInt(endStr);
        if (!isNaN(start) && !isNaN(end)) {
          const s = Math.max(1, Math.min(start, end));
          const e = Math.min(maxPages, Math.max(start, end));
          for (let p = s; p <= e; p++) pages.add(p);
        }
      } else {
        const p = parseInt(trimmed);
        if (!isNaN(p) && p >= 1 && p <= maxPages) {
          pages.add(p);
        }
      }
    }

    return Array.from(pages).sort((a, b) => a - b);
  }

  async getSourceDocWithAnnotations() {
    if (this.state.annotations.length === 0) {
      return this.state.pdfLibDoc;
    }
    const currentBytes = await this.state.pdfLibDoc.save();
    const clonedDoc = await PDFLib.PDFDocument.load(currentBytes);
    await this.embedAnnotationsIntoPDF(clonedDoc);
    return clonedDoc;
  }

  createZipBlobFallback(entries) {
    const encoder = new TextEncoder();
    const crcTable = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) {
        c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      }
      crcTable[i] = c >>> 0;
    }
    const crc32 = (bytes) => {
      let crc = 0xffffffff;
      for (let i = 0; i < bytes.length; i++) {
        crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
      }
      return (crc ^ 0xffffffff) >>> 0;
    };

    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const entry of entries) {
      const nameBytes = encoder.encode(entry.name);
      const data = entry.data instanceof Uint8Array ? entry.data : new Uint8Array(entry.data);
      const crc = crc32(data);

      const localHeader = new ArrayBuffer(30 + nameBytes.length);
      const lv = new DataView(localHeader);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true); // UTF-8
      lv.setUint16(8, 0, true); // Store
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      new Uint8Array(localHeader, 30).set(nameBytes);

      const centralHeader = new ArrayBuffer(46 + nameBytes.length);
      const cv = new DataView(centralHeader);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      new Uint8Array(centralHeader, 46).set(nameBytes);

      localParts.push(new Uint8Array(localHeader), data);
      centralParts.push(new Uint8Array(centralHeader));
      offset += 30 + nameBytes.length + data.length;
    }

    const centralSize = centralParts.reduce((acc, part) => acc + part.length, 0);
    const eocd = new ArrayBuffer(22);
    const ev = new DataView(eocd);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    return new Blob([...localParts, ...centralParts, new Uint8Array(eocd)], {
      type: 'application/zip'
    });
  }

  async confirmSplit() {
    const mode = this.getSelectedSplitMode();

    try {
      if (mode === 'fixedZip' || mode === 'customZip') {
        const groups = this.computeSplitGroups();
        if (groups.length === 0) {
          this.showToast('Informe um intervalo ou quantidade de páginas válida.', 'warning');
          return;
        }

        this.closeAllModals();
        this.showLoading(`Preparando ${groups.length} PDF(s) para o arquivo ZIP...`, 5);

        const sourceDoc = await this.getSourceDocWithAnnotations();
        const zipEntries = [];
        const zip = typeof window.JSZip !== 'undefined' ? new window.JSZip() : null;

        for (let i = 0; i < groups.length; i++) {
          const group = groups[i];
          const pct = Math.round(((i + 1) / groups.length) * 85);
          this.showLoading(`Gerando parte ${i + 1} de ${groups.length} (${group.summary})...`, pct);

          const partDoc = await PDFLib.PDFDocument.create();
          const indices = group.pages.map((p) => p - 1);
          const copied = await partDoc.copyPages(sourceDoc, indices);
          copied.forEach((p) => partDoc.addPage(p));

          const partBytes = await partDoc.save();
          if (zip) {
            zip.file(group.fileName, partBytes);
          } else {
            zipEntries.push({ name: group.fileName, data: partBytes });
          }
        }

        this.showLoading('Compactando arquivo .ZIP...', 95);
        const zipBlob = zip
          ? await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' })
          : this.createZipBlobFallback(zipEntries);

        const baseName = (this.state.fileName || 'documento.pdf').replace(/\.pdf$/i, '');
        this.downloadBlob(zipBlob, `${baseName}_dividido.zip`);
        this.showToast(`${groups.length} PDF(s) gerados e baixados em "${baseName}_dividido.zip"!`, 'success');
        return;
      }

      // Modos 'extract' e 'remove'
      const rangeText = this.dom.splitPageRange.value.trim();
      const selectedPages = this.parsePageRange(rangeText, this.state.totalPages);

      if (selectedPages.length === 0) {
        this.showToast('Por favor, informe um intervalo de páginas válido.', 'warning');
        return;
      }

      this.closeAllModals();

      if (mode === 'extract') {
        this.showLoading('Extraindo páginas selecionadas...', 50);
        const sourceDoc = await this.getSourceDocWithAnnotations();
        const newDoc = await PDFLib.PDFDocument.create();
        const indices = selectedPages.map((p) => p - 1);
        const copied = await newDoc.copyPages(sourceDoc, indices);
        copied.forEach((p) => newDoc.addPage(p));

        const bytes = await newDoc.save();
        const blob = new Blob([bytes], { type: 'application/pdf' });
        this.downloadBlob(blob, `paginas_extraidas_${this.state.fileName}`);
        this.showToast(`${selectedPages.length} página(s) extraída(s) com sucesso!`, 'success');
      } else if (mode === 'remove') {
        if (selectedPages.length >= this.state.totalPages) {
          this.showToast('Você não pode remover todas as páginas do documento.', 'error');
          return;
        }

        this.pushUndoState();
        this.showLoading('Removendo páginas...', 50);

        const sortedDesc = [...selectedPages].sort((a, b) => b - a);
        for (const p of sortedDesc) {
          this.state.pdfLibDoc.removePage(p - 1);
          this.state.annotations = this.state.annotations
            .filter((a) => a.page !== p)
            .map((a) => {
              if (a.page > p) a.page--;
              return a;
            });
        }

        await this.refreshPDF();
        this.showToast(`${selectedPages.length} página(s) removida(s)!`, 'success');
      }
    } catch (err) {
      console.error('Erro na operação de dividir/extrair:', err);
      this.showToast('Erro na operação: ' + err.message, 'error');
    } finally {
      this.hideLoading();
    }
  }

  /* ========================================================
     20. AÇÕES GERAIS E DISPATCHER
     ======================================================== */
  handleAction(action, btn) {
    switch (action) {
      case 'open': this.dom.fileInput.click(); break;
      case 'merge': this.openMergeModal(); break;
      case 'split': this.openSplitModal(); break;
      case 'save': this.openSaveModal(); break;
      case 'addPage': this.addBlankPage(); break;
      case 'deletePage': this.promptDeletePage(); break;
      case 'rotatePage': this.toggleDropdown(btn); break;
      case 'rotate90':
        this.rotatePage(this.state.currentPage, 90);
        this.closeAllDropdowns();
        break;
      case 'rotate180':
        this.rotatePage(this.state.currentPage, 180);
        this.closeAllDropdowns();
        break;
      case 'rotate270':
        this.rotatePage(this.state.currentPage, 270);
        this.closeAllDropdowns();
        break;
      case 'zoomIn': this.zoomIn(); break;
      case 'zoomOut': this.zoomOut(); break;
      case 'fitPage': this.zoomFitPage(); break;
      case 'fitWidth': this.zoomFitWidth(); break;
      case 'undo': this.undo(); break;
      case 'redo': this.redo(); break;
    }
  }

  toggleDropdown(triggerBtn) {
    const group = triggerBtn.closest('.toolbar__group') || triggerBtn.parentElement;
    const dropdown = group.querySelector('.toolbar__dropdown');
    if (!dropdown) return;

    const isOpen = dropdown.getAttribute('aria-hidden') === 'false';
    this.closeAllDropdowns();
    if (!isOpen) {
      dropdown.setAttribute('aria-hidden', 'false');
    }
  }

  closeAllDropdowns() {
    document.querySelectorAll('.toolbar__dropdown').forEach((d) => {
      d.setAttribute('aria-hidden', 'true');
    });
  }

  showContextMenu(e, pageNum) {
    this.state.contextMenuPage = pageNum;
    const menu = this.dom.contextMenu;
    menu.style.left = `${e.clientX}px`;
    menu.style.top = `${e.clientY}px`;
    menu.setAttribute('aria-hidden', 'false');
  }

  hideContextMenu() {
    this.dom.contextMenu.setAttribute('aria-hidden', 'true');
    this.state.contextMenuPage = null;
  }

  openModal(modal) {
    modal.setAttribute('aria-hidden', 'false');
  }

  closeAllModals() {
    document.querySelectorAll('.modal').forEach((m) => {
      m.setAttribute('aria-hidden', 'true');
    });
  }

  toggleLeftSidebar() {
    const isCollapsed = this.dom.leftSidebar.getAttribute('data-collapsed') === 'true';
    this.dom.leftSidebar.setAttribute('data-collapsed', !isCollapsed);
  }

  toggleRightSidebar() {
    const isCollapsed = this.dom.rightSidebar.getAttribute('data-collapsed') === 'true';
    this.dom.rightSidebar.setAttribute('data-collapsed', !isCollapsed);
  }

  /* ========================================================
     21. UTILITÁRIOS
     ======================================================== */
  showLoading(message = 'Processando...', progress = null) {
    this.dom.loadingMessage.textContent = message;
    if (this.dom.loadingProgress) {
      if (progress !== null) {
        this.dom.loadingProgress.style.width = `${Math.max(0, Math.min(100, progress))}%`;
      } else {
        this.dom.loadingProgress.style.width = '100%';
      }
    }
    this.dom.loadingOverlay.setAttribute('aria-hidden', 'false');
  }

  hideLoading() {
    this.dom.loadingOverlay.setAttribute('aria-hidden', 'true');
    if (this.dom.loadingProgress) {
      this.dom.loadingProgress.style.width = '0%';
    }
  }

  showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast toast--${type}`;

    const icons = {
      info: 'fa-info-circle',
      success: 'fa-check-circle',
      error: 'fa-exclamation-circle',
      warning: 'fa-exclamation-triangle'
    };

    toast.innerHTML = `
      <i class="fas ${icons[type] || 'fa-info-circle'} toast__icon"></i>
      <span class="toast__message">${message}</span>
      <button class="toast__close" title="Fechar">&times;</button>
    `;

    toast.querySelector('.toast__close').addEventListener('click', () => {
      toast.remove();
    });

    this.dom.toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(100%)';
      setTimeout(() => toast.remove(), 250);
    }, 3800);
  }

  updateStatusInfo() {
    this.dom.fileName.textContent = this.state.fileName;
    this.dom.statusFileName.textContent = this.state.fileName;
    this.dom.statusCurrentPage.textContent = this.state.currentPage;
    this.dom.statusTotalPages.textContent = this.state.totalPages;
    this.dom.statusFileSize.innerHTML = `<i class="fas fa-hdd"></i><span>${this.formatFileSize(this.state.fileSize)}</span>`;
  }

  formatFileSize(bytes) {
    if (!bytes || bytes === 0) return '—';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  }

  downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 100);
  }
}

// Iniciar aplicação
window.pdfEditorApp = new PDFEditorApp();
