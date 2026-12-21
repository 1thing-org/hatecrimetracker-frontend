import Modal from 'react-modal';
import moment from 'moment'
import { useState, useEffect } from 'react'
import { stateFullName } from '../utility/Utils.js'
import { Button, Card, CardBody, Row, Col, CardImg } from 'reactstrap'
import { useTranslation } from 'react-i18next';
import { Input } from 'rsuite';
import { FaUser, FaNewspaper, FaShareAlt, FaCheck } from 'react-icons/fa';
import donationIcon from '../assets/images/icons/donation.svg';
import policeTipLineIcon from '../assets/images/icons/police-line.svg';
import helpTheVictimIcon from '../assets/images/icons/victim-support.svg';
import openInNewTab from '../assets/images/icons/launch_black_24dp.svg';
import closeIcon from '../assets/images/icons/close_black_24dp.svg';
import { shareOrCopyIncident } from '../utility/share';
import IncidentDetailContent, {
    getIncidentTitle,
    getIncidentAbstract,
    isUserReportIncident,
    isVideoUrl,
} from './IncidentDetailContent';

const INCR_COUNT = 10;

const IncidentList = (props) => {
    if (typeof document !== 'undefined' && document.getElementById('root')) {
        Modal.setAppElement('#root');
    }
    const [modalIsOpen, setModalIsOpen] = useState(false);
    const [modalData, setModalData] = useState(null);
    const [copiedId, setCopiedId] = useState(null);

    const handleCardShare = async (incident) => {
        if (!incident?.id) return;
        try {
            const outcome = await shareOrCopyIncident(incident.id, getTitle(incident));
            if (outcome === 'copied') {
                setCopiedId(incident.id);
                setTimeout(() => {
                    setCopiedId((prev) => (prev === incident.id ? null : prev));
                }, 2000);
            }
        } catch (err) {
            console.error('Failed to share incident:', err);
        }
    };
    // Gallery modal — fired by clicking an attachment thumbnail. Shows all
    // images / videos of the row as a navigable carousel.
    const [galleryOpen, setGalleryOpen] = useState(false);
    const [galleryUrls, setGalleryUrls] = useState([]);
    const [galleryIndex, setGalleryIndex] = useState(0);
    const openGallery = (urls, startIndex) => {
        if (!Array.isArray(urls) || urls.length === 0) return;
        setGalleryUrls(urls);
        setGalleryIndex(Math.max(0, Math.min(startIndex || 0, urls.length - 1)));
        setGalleryOpen(true);
    };
    const closeGallery = () => setGalleryOpen(false);
    const galleryNext = () => setGalleryIndex(i => (i + 1) % galleryUrls.length);
    const galleryPrev = () => setGalleryIndex(i => (i - 1 + galleryUrls.length) % galleryUrls.length);

    // Allow keyboard navigation (←/→/Esc) while the gallery is open.
    useEffect(() => {
        if (!galleryOpen) return;
        const onKey = (e) => {
            if (e.key === "ArrowRight") galleryNext();
            else if (e.key === "ArrowLeft") galleryPrev();
            else if (e.key === "Escape") closeGallery();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [galleryOpen, galleryUrls.length]);
    const getModalWidth = () => {
        const screenWidth = window.innerWidth;
        if (screenWidth < 600) return '95%';
        else if (screenWidth < 1000) return '70%';
        else return '50%';
    }
    const getModalHeight = () => {
        if (window.innerWidth < 600 && window.innerHeight < 1000) return '95%';
        else return;
    }
    const modalStyle = {
        overlay: {
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.75)'
        },
        content: {
            position: 'fixed',
            width: getModalWidth(),
            height: getModalHeight(),
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            background: '#292D33',
            overflow: 'auto',
            WebkitOverflowScrolling: 'touch',
            borderRadius: '4px',
            outline: 'none',
            padding: '40px'
        }
    };
    const openModal = () => {
        setModalIsOpen(true);
    }
    const closeModal = () => {
        setModalIsOpen(false);
    }
    const { t } = useTranslation();
    const [visibleLimit, setVisibleLimit] = useState(20);
    useEffect(() => {
        setVisibleLimit(INCR_COUNT);
    }, [props.data])
    const getTitle = getIncidentTitle;
    const getAbstract = getIncidentAbstract;
    const maybeGetHelpSection = (incident) => {
        const hasDonation = Boolean(incident?.donation_link);
        const hasPoliceTip = Boolean(incident?.police_tip_line && incident.police_tip_line !== "NA");
        const hasHelpVictim = Boolean(incident?.help_the_victim);
        if (!hasDonation && !hasPoliceTip && !hasHelpVictim) {
            return null;
        }
        return (
            <div className='incident-card-help'>
                {hasDonation && (
                    <div className='incident-card-help-item'>
                        <img className='incident-card-help-icon' src={donationIcon} alt='donation link' />
                        <a
                            className='incident-card-help-link'
                            href={incident.donation_link}
                            target='_blank'
                            rel='noopener noreferrer'
                        >
                            {t('make_a_donation')}
                            <img className='incident-card-help-external' src={openInNewTab} alt='' aria-hidden='true' />
                        </a>
                    </div>
                )}
                {hasPoliceTip && (
                    <div className='incident-card-help-item'>
                        <img className='incident-card-help-icon' src={policeTipLineIcon} alt='police tip line' />
                        <p className='incident-card-help-text'>
                            <b>{t('police_tip_line')}</b>: {incident.police_tip_line}
                        </p>
                    </div>
                )}
                {hasHelpVictim && (
                    <div className='incident-card-help-item'>
                        <img className='incident-card-help-icon' src={helpTheVictimIcon} alt='help the victim' />
                        <p className='incident-card-help-text'>
                            <b>{t('other_ways_to_help')}</b>: {incident.help_the_victim}
                        </p>
                    </div>
                )}
            </div>
        );
    };
    const hasDonationLink = (incident) =>
        Boolean(incident?.donation_link && String(incident.donation_link).trim());

    const [searchTerm, setSearchTerm] = useState("");
    const [donationOnly, setDonationOnly] = useState(false);

    const normalizedSearch = (searchTerm || "").trim().toLowerCase();
    const donationCount = (props.data || []).reduce(
        (count, item) => (hasDonationLink(item) ? count + 1 : count),
        0
    );

    const filteredData = (props.data || []).filter((d) => {
        if (donationOnly && !hasDonationLink(d)) {
            return false;
        }
        if (normalizedSearch === "") {
            return true;
        }
        const title = (getTitle(d) || "").toLowerCase();
        const abstract = (getAbstract(d) || "").toLowerCase();
        return title.includes(normalizedSearch) || abstract.includes(normalizedSearch);
    });

    const displayedData =
        normalizedSearch === "" ? filteredData.slice(0, visibleLimit) : filteredData;

    return (
        <div>
            <Input
                className="mb-1"
                type="text"
                placeholder={t('search_for_news')}
                onChange={(value) => {
                    setSearchTerm(value);
                    setVisibleLimit(INCR_COUNT);
                }} />

            <div className="incident-list-filters">
                <button
                    type="button"
                    className={`incident-donation-filter-btn${donationOnly ? ' is-active' : ''}`}
                    aria-pressed={donationOnly}
                    onClick={() => {
                        setDonationOnly((prev) => !prev);
                        setVisibleLimit(INCR_COUNT);
                    }}
                >
                    <img className="incident-donation-filter-icon" src={donationIcon} alt="" aria-hidden="true" />
                    <span>{t('donation_link_only')}</span>
                    <span className="incident-donation-filter-count">({donationCount})</span>
                </button>
            </div>

            <div className='incident-list'>
                {displayedData.length === 0 && donationOnly ? (
                    <p className="incident-list-empty">{t('no_incidents_with_donation_link')}</p>
                ) : null}
                {
                    displayedData.map((d, idx) => {
                        const isUserReport = isUserReportIncident(d);

                        return (
                            <div className={`incident-card${isUserReport ? ' is-user-report' : ''}`} key={idx}>
                                <Card className="border-0 shadow-sm mx-0">
                                    <CardBody className="p-0">
                                        {/* User-reported incidents typically have no title
                                            (or an auto-generated one), so the title link is
                                            hidden for them — the description below is the
                                            primary content, and clicking an attachment still
                                            opens the modal. News rows keep their title link. */}
                                        {!isUserReport && (
                                            <a className='incident-title'
                                                onClick={() => {
                                                    setModalData(d);
                                                    openModal();
                                                }}>{getTitle(d)}</a>
                                        )}
                                        <div className='incident-meta-row'>
                                            <p className='location-time'>
                                                {props.showSelfReport && (
                                                    <span
                                                        className={`source-icon ${isUserReport ? 'user-report' : 'news-report'}`}
                                                        data-tooltip={isUserReport ? t('user_reported') : t('media_reported')}
                                                        aria-label={isUserReport ? t('user_reported') : t('media_reported')}
                                                        role="img"
                                                    >
                                                        {isUserReport
                                                            ? <FaUser aria-hidden="true" />
                                                            : <FaNewspaper aria-hidden="true" />}
                                                    </span>
                                                )}
                                                {stateFullName(d.incident_location)} | {moment(d.incident_time).format('MM/DD/YYYY')}
                                            </p>
                                            {d.id && (
                                                <button
                                                    type='button'
                                                    className={`incident-card-share-btn${copiedId === d.id ? ' is-copied' : ''}`}
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        handleCardShare(d);
                                                    }}
                                                    aria-label={`Share incident ${d.id}`}
                                                    title={t('share_link')}
                                                >
                                                    {copiedId === d.id
                                                        ? <FaCheck aria-hidden="true" />
                                                        : <FaShareAlt aria-hidden="true" />}
                                                    <span>{copiedId === d.id ? t('copied') : t('share')}</span>
                                                </button>
                                            )}
                                        </div>
                                        <p className='description'>{getAbstract(d)}</p>
                                        {maybeGetHelpSection(d)}
                                        {Array.isArray(d.attachments) && d.attachments.length > 0 && (
                                            <Row className="gx-2 gy-2 mt-2">
                                                {d.attachments.map((url, i) => (
                                                    <Col xs="4" md="3" key={i}>
                                                        {isVideoUrl(url) ? (
                                                            <video
                                                                src={url}
                                                                muted
                                                                playsInline
                                                                preload="metadata"
                                                                style={{
                                                                    aspectRatio: '1 / 1',
                                                                    width: '100%',
                                                                    objectFit: "cover",
                                                                    cursor: "pointer",
                                                                    background: "#000",
                                                                    borderRadius: 4,
                                                                }}
                                                                onClick={() => openGallery(d.attachments, i)}
                                                            />
                                                        ) : (
                                                            <CardImg
                                                                alt={`attachment-${i + 1}`}
                                                                src={url}
                                                                style={{
                                                                    aspectRatio: '1 / 1',
                                                                    width: '100%',
                                                                    objectFit: "cover",
                                                                    cursor: "pointer"
                                                                }}
                                                                onClick={() => openGallery(d.attachments, i)}
                                                            />
                                                        )}
                                                    </Col>
                                                ))}
                                            </Row>
                                        )}
                                    </CardBody>
                                </Card>
                                <div className="incident-divider" />
                            </div>
                        )

                    })
                }

            </div>
            <Modal
                isOpen={modalIsOpen}
                onRequestClose={closeModal}
                contentLabel="Incident details modal"
                style={modalStyle}
                className="details-modal"
            >
                <img className='close-modal-button' src={closeIcon} alt='close the modal' onClick={closeModal} />
                <IncidentDetailContent incident={modalData} onOpenGallery={openGallery} />
            </Modal>

            {/* Attachment gallery: opened by clicking any attachment thumbnail.
                Shows images and videos for the row as a navigable carousel. */}
            <Modal
                isOpen={galleryOpen}
                onRequestClose={closeGallery}
                contentLabel="Attachment gallery"
                style={{
                    overlay: {
                        position: 'fixed',
                        top: 0, left: 0, right: 0, bottom: 0,
                        backgroundColor: 'rgba(0, 0, 0, 0.9)',
                        zIndex: 1000,
                    },
                    content: {
                        position: 'fixed',
                        inset: 0,
                        background: 'transparent',
                        border: 'none',
                        padding: 0,
                        overflow: 'hidden',
                    },
                }}
                className="gallery-modal"
            >
                <div className="gallery-root" onClick={closeGallery}>
                    <button
                        type="button"
                        className="gallery-close"
                        onClick={(e) => { e.stopPropagation(); closeGallery(); }}
                        aria-label="Close"
                    >
                        ×
                    </button>

                    {galleryUrls.length > 1 && (
                        <button
                            type="button"
                            className="gallery-nav gallery-prev"
                            onClick={(e) => { e.stopPropagation(); galleryPrev(); }}
                            aria-label="Previous"
                        >
                            ‹
                        </button>
                    )}

                    <div className="gallery-stage" onClick={(e) => e.stopPropagation()}>
                        {galleryUrls[galleryIndex] && (
                            isVideoUrl(galleryUrls[galleryIndex]) ? (
                                <video
                                    key={galleryUrls[galleryIndex]}
                                    src={galleryUrls[galleryIndex]}
                                    controls
                                    autoPlay
                                    playsInline
                                    className="gallery-media"
                                />
                            ) : (
                                <img
                                    key={galleryUrls[galleryIndex]}
                                    src={galleryUrls[galleryIndex]}
                                    alt={`attachment ${galleryIndex + 1}`}
                                    className="gallery-media"
                                />
                            )
                        )}
                    </div>

                    {galleryUrls.length > 1 && (
                        <button
                            type="button"
                            className="gallery-nav gallery-next"
                            onClick={(e) => { e.stopPropagation(); galleryNext(); }}
                            aria-label="Next"
                        >
                            ›
                        </button>
                    )}

                    {galleryUrls.length > 1 && (
                        <div className="gallery-counter" onClick={(e) => e.stopPropagation()}>
                            {galleryIndex + 1} / {galleryUrls.length}
                        </div>
                    )}
                </div>
            </Modal>
            {props.data.length ?
                (<div className='icon-description'>
                    <div className='col'>
                        <img className='icon' src={donationIcon} alt='donation link' />
                        <p className='description'>{t('donate_to_support')}</p>
                    </div>
                    <div className='col'>
                        <img className='icon' src={policeTipLineIcon} alt='police tip line' />
                        <p className='description'>{t('tips_needed_from_police')}</p>
                    </div>
                    <div className='col'>
                        <img className='icon' src={helpTheVictimIcon} alt='help the victim' />
                        <p className='description'>{t('provide_addtional_support')}</p>
                    </div>
                </div>)
                : null}
            {visibleLimit < filteredData.length && normalizedSearch === "" ?
                (<div align='center'><Button className='btn-loadmore' size="sm" onClick={() => setVisibleLimit(visibleLimit + INCR_COUNT)}>{t('load_more')}.</Button></div>)
                : null}
        </div>
    )
}
export default IncidentList
