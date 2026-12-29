import { notFound } from "next/navigation";
import { GAMES_CATALOG, getGameBySlug } from "@/data/gamesCatalog";
import GameRouterClient from "@/components/GameRouterClient";

export function generateStaticParams() {
  return GAMES_CATALOG.map((game) => ({ slug: game.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const game = getGameBySlug(slug);
  if (!game) {
    return { title: "Game Not Found — Gamerkie Card Arena" };
  }
  return {
    title: `${game.title} — Play Free Online on Gamerkie`,
    description: game.description,
  };
}

export default async function SingleGamePage({ params }) {
  const { slug } = await params;
  const game = getGameBySlug(slug);
  if (!game) notFound();

  return <GameRouterClient game={game} />;
}
