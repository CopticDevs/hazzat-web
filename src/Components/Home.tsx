import { useContext, useEffect, useState } from "react";
import { EnvironmentContext } from "../Contexts/Environment/EnvironmentContext";
import { LanguageContext } from "../LanguageContext";
import { strings } from "../l8n";
import LocalizedMessage from "../LocalizedMessage";
import { HymnsDataProvider } from "../Providers/HymnsDataProvider/HymnsDataProvider";
import { INavMenuItem } from "../Types/INavMenuItem";
import { formatDateRange, getCurrentSeasons, getUpcomingSeasons, SeasonWithDates } from "../Utils/SeasonDateUtils";
import "./Home.css";
import LoadingSpinner from "./LoadingSpinner";
import MainPaper from "./MainPaper";
import MyNavLink from "./MyNavLink";
import SidePaper from "./SidePaper";

interface IProps {
    navItems: INavMenuItem[];
}

function Home(props: IProps) {
    const { languageProperties } = useContext(LanguageContext);
    const { environmentProperties } = useContext(EnvironmentContext);
    const [currentSeasons, setCurrentSeasons] = useState<SeasonWithDates[]>([]);
    const [upcomingSeasons, setUpcomingSeasons] = useState<SeasonWithDates[]>([]);
    const [commonSeasons, setCommonSeasons] = useState<SeasonWithDates[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        document.title = "hazzat.com";
        
        const loadSeasons = async () => {
            try {
                const dataProvider = new HymnsDataProvider(
                    languageProperties.localeName,
                    environmentProperties.baseUrl,
                    environmentProperties.cloudFrontUrl
                );
                
                const seasons = await dataProvider.getSeasonList();
                
                const current = getCurrentSeasons(seasons);
                const upcoming = getUpcomingSeasons(seasons, new Date(), 4);
                
                setCurrentSeasons(current);
                setUpcomingSeasons(upcoming);
                setCommonSeasons(seasons.filter(season =>
                    (!season.isDateSpecific || !season.dateRanges?.length) &&
                    !current.some(active => active.id === season.id)
                ));
            } catch (error) {
                console.error('Error loading seasons:', error);
            } finally {
                setIsLoading(false);
            }
        };
        
        loadSeasons();
    }, [languageProperties, environmentProperties]);

    function seasonSection(className: string, title: string, seasons: SeasonWithDates[]) {
        return (
            <div className={`${className} mb-4`}>
                <h3 className="section-title">{title}</h3>
                {seasons.map((season) => (
                    <MyNavLink key={season.id} to={`/Seasons/${season.id}`} className="season-link">
                        <div className="season-card mb-3">
                            <p className="navLink season-card-title">
                                {season.displayName}
                            </p>
                            {season.dateStart && season.dateEnd && (
                                <p className="season-card-date">
                                    {formatDateRange(season.dateStart, season.dateEnd, languageProperties.localeName)}
                                </p>
                            )}
                        </div>
                    </MyNavLink>
                ))}
            </div>
        );
    }

    return (
        <div className={languageProperties.isRtl ? "dirRtl home-page" : "home-page"}>
            <MainPaper>
                <h1 className="visually-hidden">Hazzat — {strings.home}</h1>
                {isLoading ? (
                    <LoadingSpinner />
                ) : (
                    <>
                        {seasonSection("current-seasons-section",
                            currentSeasons.length > 1 ? strings.currentSeasons : strings.currentSeason, currentSeasons)}
                        {upcomingSeasons.length > 0 &&
                            seasonSection("upcoming-seasons-section", strings.upcomingSeasons, upcomingSeasons)}
                        {commonSeasons.length > 0 &&
                            seasonSection("common-seasons-section", strings.commonSeasons, commonSeasons)}

                        {/* Other Services Section */}
                        <div className="other-links-section">
                            <h3 className="section-title">
                                <LocalizedMessage of="otherServices" />
                            </h3>
                            
                            {/* Other navigation items */}
                            {props.navItems.map((item) => {
                                if (item.disabled || item.id === "home" || item.id === "seasons") return null;
                                return (
                                    <p key={item.id}>
                                        <MyNavLink to={item.location} className="navLink">
                                            <LocalizedMessage of={item.id} />
                                        </MyNavLink>
                                    </p>
                                );
                            })}
                        </div>
                    </>
                )}
            </MainPaper>

            <SidePaper />
        </div>
    );
}

export default Home;
