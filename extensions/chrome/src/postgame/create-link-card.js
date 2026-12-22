export const createLinkCard = ({ site, id, side }) => ({
  isLink: true,
  address: `${import.meta.env.VITE_SITE_URL}/${site}/${id}#side=${side}`,
});
