(function () {
  const STYLES = [
    { id: "cartoon", name: "Cartoon" },
    { id: "watercolor", name: "Watercolor" },
    { id: "line-art", name: "Line art" },
    { id: "renaissance", name: "Renaissance" },
    { id: "pop-art", name: "Pop art" },
    { id: "floral", name: "Floral" },
    { id: "oil", name: "Oil paint" },
    { id: "holiday", name: "Holiday" }
  ];
  const PRODUCTS = [
    {
      id: "mug",
      name: "Mug",
      blurb: "The art wraps with the barrel of the cup and keeps the porcelain highlights and handle clear."
    },
    {
      id: "tee",
      name: "T-shirt",
      blurb: "A chest print that follows the drape and the shadows already in the fabric, including light ink on a dark shirt."
    },
    {
      id: "pillow",
      name: "Pillow",
      blurb: "The portrait sits on the front panel with a soft bulge, so it reads as a stuffed cushion, not a flat poster."
    },
    {
      id: "hoodie",
      name: "Hoodie",
      blurb: "Printed on the body of a hanging hoodie, with the knit catching light around the hood and seams."
    },
    {
      id: "canvas",
      name: "Canvas",
      blurb: "A full-bleed portrait on a gallery canvas, cropped to the stretcher, with the wall light left intact."
    },
    {
      id: "phone",
      name: "Phone case",
      blurb: "The print covers the case back and leaves the camera island open. No brand mark is implied."
    },
    {
      id: "ornament",
      name: "Ornament",
      blurb: "A spherical wrap on a holiday bauble, with the cap left clear and the surface sparkle kept in the highlights."
    },
    {
      id: "blanket",
      name: "Blanket",
      blurb: "The portrait follows the top fold of a stacked throw, so the knit texture and folded edge stay visible."
    }
  ];

  const state = { style: "watercolor", product: "mug" };
  const manifest = {
    ready_styles: STYLES.map((s) => s.id),
    ready_mockups: STYLES.flatMap((s) => PRODUCTS.map((p) => s.id + "--" + p.id))
  };

  const stageImage = document.getElementById("stage-image");
  const stageStatus = document.getElementById("stage-status");
  const pendingBadge = document.getElementById("pending-badge");
  const styleChips = document.getElementById("style-chips");
  const productChips = document.getElementById("product-chips");
  const styleGrid = document.getElementById("style-grid");
  const productGrid = document.getElementById("product-grid");
  const printBtn = document.getElementById("print-btn");
  const printDialog = document.getElementById("print-dialog");
  const printImage = document.getElementById("print-image");
  const printTitle = document.getElementById("print-title");

  function styleById(id) {
    return STYLES.find((s) => s.id === id);
  }
  function productById(id) {
    return PRODUCTS.find((p) => p.id === id);
  }
  function styleReady(id) {
    return manifest.ready_styles.indexOf(id) !== -1;
  }
  function mockupReady(style, product) {
    return manifest.ready_mockups.indexOf(style + "--" + product) !== -1;
  }
  function styleThumb(id) {
    if (styleReady(id)) return "images/styles/" + id + ".png";
    return "images/placeholders/" + id + ".jpg";
  }
  function mockupSrc(style, product) {
    if (mockupReady(style, product)) return "images/mockups/" + style + "--" + product + ".jpg";
    return "images/mockups/photo--" + product + ".jpg";
  }

  function renderChips() {
    styleChips.innerHTML = STYLES.map((s) => {
      const selected = s.id === state.style;
      return (
        '<button type="button" class="chip" role="option" aria-selected="' +
        selected +
        '" data-style="' +
        s.id +
        '">' +
        s.name +
        "</button>"
      );
    }).join("");
    productChips.innerHTML = PRODUCTS.map((p) => {
      const selected = p.id === state.product;
      return (
        '<button type="button" class="chip" role="option" aria-selected="' +
        selected +
        '" data-product="' +
        p.id +
        '">' +
        p.name +
        "</button>"
      );
    }).join("");
  }

  function renderStyleWall() {
    styleGrid.innerHTML = STYLES.map((s) => {
      const pending = styleReady(s.id) ? "Click to preview" : "Preview";
      return (
        '<button type="button" class="style-card" data-style="' +
        s.id +
        '"><img src="' +
        styleThumb(s.id) +
        '" alt="' +
        s.name +
        ' style preview"><span class="cap"><strong>' +
        s.name +
        "</strong><span>" +
        pending +
        "</span></span></button>"
      );
    }).join("");
  }

  function renderProductGrid() {
    productGrid.innerHTML = PRODUCTS.map((p) => {
      return (
        '<button type="button" class="product-card" data-product="' +
        p.id +
        '"><img src="' +
        mockupSrc(state.style, p.id) +
        '" alt="' +
        p.name +
        ' preview"><span class="cap"><strong>' +
        p.name +
        "</strong><p>" +
        p.blurb +
        "</p></span></button>"
      );
    }).join("");
  }

  function updateStage() {
    const style = styleById(state.style);
    const product = productById(state.product);
    const ready = mockupReady(state.style, state.product) && styleReady(state.style);
    stageStatus.textContent = style.name + " × " + product.name;
    pendingBadge.hidden = ready;
    const src = mockupSrc(state.style, state.product);
    stageImage.alt = "Preview of the sample pet as " + style.name + " on a " + product.name.toLowerCase();
    if (stageImage.getAttribute("src") !== src) stageImage.src = src;
    renderChips();
    document.querySelectorAll(".product-card img").forEach((img) => {
      const id = img.closest("[data-product]").getAttribute("data-product");
      img.src = mockupSrc(state.style, id);
    });
  }

  function setStyle(id) {
    if (!styleById(id)) return;
    state.style = id;
    updateStage();
  }
  function setProduct(id) {
    if (!productById(id)) return;
    state.product = id;
    updateStage();
  }

  styleChips.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-style]");
    if (btn) setStyle(btn.getAttribute("data-style"));
  });
  productChips.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-product]");
    if (btn) setProduct(btn.getAttribute("data-product"));
  });
  styleGrid.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-style]");
    if (!btn) return;
    setStyle(btn.getAttribute("data-style"));
    document.getElementById("demo").scrollIntoView({ behavior: "smooth", block: "center" });
  });
  productGrid.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-product]");
    if (!btn) return;
    setProduct(btn.getAttribute("data-product"));
    document.getElementById("demo").scrollIntoView({ behavior: "smooth", block: "center" });
  });

  printBtn.addEventListener("click", () => {
    const product = productById(state.product);
    printTitle.textContent = product.name + " print file";
    printImage.src = "images/prints/" + product.id + "-print-preview.jpg";
    printImage.alt = "Print file preview for the " + product.name.toLowerCase() + ", with size and DPI";
    if (typeof printDialog.showModal === "function") printDialog.showModal();
  });

  stageImage.addEventListener("error", () => {
    const fallback = "images/mockups/photo--" + state.product + ".jpg";
    if (stageImage.getAttribute("src") !== fallback) {
      stageImage.src = fallback;
      pendingBadge.hidden = false;
    }
  });

  renderChips();
  renderStyleWall();
  renderProductGrid();
  updateStage();

  fetch("images/manifest.json", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (!data) return;
      manifest.ready_styles = data.ready_styles || [];
      manifest.ready_mockups = data.ready_mockups || [];
      renderStyleWall();
      renderProductGrid();
      updateStage();
    })
    .catch(() => {});
})();
