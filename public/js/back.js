const backLink = document.querySelector("[data-back]");
if (backLink) {
  backLink.addEventListener("click", (event) => {
    event.preventDefault();
    history.back();
  });
}
