import logo from "../../../img/icons/logo.png";

export const Footer = () => {
  return (
    <footer
      id="footer"
      className="flex justify-around px-8 lg:px-12 xl:px-16 py-5 items-center"
    >
      <div className="footer__logo mr-4">
        <img src={logo} alt="" />
      </div>
      <div className="lg:flex">
        <div className="footer__column mb-4 lg:mb-0 lg:mr-4">
          <div className="footer__text pb-10 text-darkBlue text-2xl xl:text-3xl font-bold">
            WhatsApp:
          </div>
          <div className="footer__data text-xl xl:text-2xl text-darkBlue">
            <a href="https://wa.me/77471507105">Дамели: +7 747 150 7105</a><br /><a href="https://wa.me/77015266695">Елнара: +7 701 526 6695</a>
          </div>
        </div>
        <div className="footer__column mb-4 lg:mb-0 lg:mr-4">
          <div className="footer__text pb-10 text-darkBlue text-2xl xl:text-3xl font-bold">
            E-mail:
          </div>
          <div className="footer__data text-xl xl:text-2xl text-darkBlue">
            bekae07@gmail.com
          </div>
        </div>
        <div className="footer__column">
          <div className="footer__text pb-10 text-darkBlue text-2xl xl:text-3xl font-bold">
            Instagram:
          </div>
          <a target="_blank" href="https://www.instagram.com/u1ren.kz/" className="footer__data inline-block text-xl xl:text-2xl text-darkBlue">
            @u1ren.kz
          </a>
        </div>
      </div>
    </footer>
  );
};
