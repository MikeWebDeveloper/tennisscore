"use client"

import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { BarChart3 } from "lucide-react"
import { Sparkles } from "lucide-react"
import { ExternalLink } from "lucide-react"
import { Users } from "lucide-react"
import { Trophy } from "lucide-react"
import { Clock } from "lucide-react"
import { Match, Player } from "@/lib/types"
import { formatDate } from "@/lib/utils"
import { Link } from "@/i18n/navigation"
import { useTranslations } from "@/i18n"
import { useParams } from "next/navigation"

interface AdminMatchCardProps {
  match: Match & {
    playerOneName: string
    playerTwoName: string
    playerThreeName?: string
    playerFourName?: string
    createdByEmail?: string
    playerOne?: Player
    playerTwo?: Player
    playerThree?: Player
    playerFour?: Player
  }
}

/** The AI analysis needs a few points to say anything (the server refuses fewer than 4) */
const MIN_AI_POINTS = 4

export function AdminMatchCard({ match }: AdminMatchCardProps) {
  const t = useTranslations('common')
  const tAdmin = useTranslations('admin')
  const params = useParams()
  const locale = params.locale as string
  // A deleted match no longer opens; the match page and the AI work only on live data
  const canOpen = !match.isDeleted
  const canAnalyse = canOpen && (match.pointLog?.length ?? 0) >= MIN_AI_POINTS
  
  // Parse score to show current/final score
  const getMatchScore = () => {
    try {
      const scoreData = typeof match.score === 'string' ? JSON.parse(match.score) : match.score
      if (scoreData?.sets && Array.isArray(scoreData.sets)) {
        return scoreData.sets.map((set: [number, number]) => `${set[0]}-${set[1]}`).join(', ')
      }
      return "0-0"
    } catch {
      return "0-0"
    }
  }

  const getStatusBadge = () => {
    switch (match.status) {
      case "completed":
        return <Badge variant="secondary" className="text-xs">{t('completed')}</Badge>
      case "in-progress":
        return <Badge variant="default" className="text-xs bg-green-600">{t('live')}</Badge>
      case "retired":
        return <Badge variant="destructive" className="text-xs">{t('retiredStatus')}</Badge>
      default:
        return <Badge variant="outline" className="text-xs">{match.status}</Badge>
    }
  }

  const getMatchTypeInfo = () => {
    if (match.isDoubles) {
      return {
        icon: <Users className="h-3.5 w-3.5" />,
        label: t('matchTypes.doublesType'),
        players: `${match.playerOneName} & ${match.playerThreeName || t('unknownPlayer')} ${t('vs')} ${match.playerTwoName} & ${match.playerFourName || t('unknownPlayer')}`
      }
    }
    return {
      icon: <Users className="h-3.5 w-3.5" />,
      label: t('matchTypes.singlesType'), 
      players: `${match.playerOneName} ${t('vs')} ${match.playerTwoName}`
    }
  }

  const matchTypeInfo = getMatchTypeInfo()

  return (
    <Card className="group hover:shadow-md transition-all duration-200 w-full">
      <CardContent className="p-4">
        <div className="flex items-center justify-between space-x-4">
          {/* Left side: Match info */}
          <div className="flex-1 min-w-0 space-y-2">
            {/* Tournament and date */}
            <div className="flex items-center space-x-2 text-xs text-muted-foreground">
              <Clock className="h-3 w-3" />
              <span>{formatDate(match.matchDate)}</span>
              {match.tournamentName && (
                <>
                  <span>•</span>
                  <Trophy className="h-3 w-3" />
                  <span className="truncate">{match.tournamentName}</span>
                </>
              )}
            </div>

            {/* Players */}
            <div className="flex items-center space-x-2">
              {matchTypeInfo.icon}
              <span className="text-sm font-medium truncate">{matchTypeInfo.players}</span>
            </div>

            {/* Created by and match type */}
            <div className="flex items-center space-x-2 text-xs text-muted-foreground">
              <span>{t('createdBy')} {match.createdByEmail || t('unknownPlayer')}</span>
              <span>•</span>
              <span>{matchTypeInfo.label}</span>
            </div>
          </div>

          {/* Right side: Status, score, and link */}
          <div className="flex-shrink-0 text-right space-y-2">
            {/* Status */}
            <div className="flex justify-end">
              {getStatusBadge()}
            </div>

            {/* Score */}
            <div className="text-sm font-mono font-semibold text-foreground">
              {getMatchScore()}
            </div>

            {/* Live link */}
            <div>
              <a 
                href={`/${locale}/live/${match.$id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center space-x-1 text-xs text-primary hover:text-primary/80 transition-colors cursor-pointer"
              >
                <span>{t('watchLive')}</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        </div>

        {/* The match page with its statistics, or straight to the AI analysis and its PDF */}
        {canOpen && (
          <div className="mt-3 flex flex-wrap justify-end gap-2 border-t pt-3">
            <Button variant="outline" size="sm" asChild className="min-h-11 sm:min-h-9">
              <Link href={`/matches/${match.$id}`} data-admin-open>
                <BarChart3 className="h-4 w-4" aria-hidden="true" />
                {tAdmin('openMatch')}
              </Link>
            </Button>
            {canAnalyse && (
              <Button size="sm" asChild className="min-h-11 sm:min-h-9 bg-violet-600 text-white hover:bg-violet-600/90">
                <Link href={`/matches/${match.$id}?ai=pdf`} title={tAdmin('aiPdfHint')} data-admin-ai-pdf>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  {tAdmin('aiPdf')}
                </Link>
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
